using System.Security.Claims;
using System.Text;
using GestionCurricular.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace GestionCurricular.Api.Services.Auditoria;

/// <summary>
/// Agrega a cada guardado los registros de cambios correspondientes, de modo que el cambio y su
/// auditoría se confirman juntos. Solo ve lo que pasa por SaveChanges: un ExecuteUpdate sobre
/// datos auditados no quedaría registrado.
/// </summary>
public sealed class RegistradorCambios(IHttpContextAccessor http) : SaveChangesInterceptor
{
    private const int LargoTitulo = 1000;

    // El registrador vive lo que dura la petición: varios guardados de una misma sección se
    // reúnen en un solo registro.
    private readonly Dictionary<object, Grupo> _grupos = [];
    private readonly Dictionary<(Type, int), string> _descripciones = [];
    private readonly HashSet<object> _creados = new(ReferenceEqualityComparer.Instance);
    private int? _idActor;

    /// <summary>
    /// Para los enlaces recibidos por correo, donde no hay sesión: el autor es el titular de la cuenta.
    /// </summary>
    public void RegistrarEnNombreDe(int idUsuario) => _idActor = idUsuario;

    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData,
        InterceptionResult<int> result)
    {
        if (eventData.Context is { } db) RegistrarAsync(db, default).GetAwaiter().GetResult();
        return result;
    }

    public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        if (eventData.Context is { } db) await RegistrarAsync(db, cancellationToken);
        return result;
    }

    private async Task RegistrarAsync(DbContext db, CancellationToken cancellationToken)
    {
        var entradas = db.ChangeTracker.Entries().ToList();
        var cambios = entradas
            .Where(item => item.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
            .ToList();
        if (cambios.Count == 0) return;

        var lote = new Lote(db, entradas, _descripciones, cancellationToken);
        var afectados = new HashSet<Grupo>();
        foreach (var entrada in cambios.Where(item =>
                     item.State == EntityState.Added && CatalogoCambios.Campos.ContainsKey(item.Metadata.ClrType)))
        {
            _creados.Add(entrada.Entity);
        }

        foreach (var entrada in cambios)
        {
            var tipo = entrada.Metadata.ClrType;
            if (CatalogoCambios.Campos.TryGetValue(tipo, out var campos))
                await AgregarCamposAsync(lote, entrada, campos, afectados);
            else if (CatalogoCambios.Filas.TryGetValue(tipo, out var fila))
                await AgregarFilaAsync(lote, entrada, fila, afectados, soloAfectados: false);
            else if (CatalogoCambios.Especiales.Contains(tipo))
                await AgregarEspecialAsync(lote, entrada, afectados);
        }

        // Las filas sin cambios de una sección afectada completan el antes y el después.
        foreach (var entrada in entradas.Where(item => item.State == EntityState.Unchanged))
        {
            if (CatalogoCambios.Filas.TryGetValue(entrada.Metadata.ClrType, out var fila))
                await AgregarFilaAsync(lote, entrada, fila, afectados, soloAfectados: true);
        }

        foreach (var grupo in afectados)
        {
            var habia = grupo.TieneContenido(antes: true);
            var queda = grupo.TieneContenido(antes: false);
            var anterior = habia ? grupo.Escribir(antes: true) : CatalogoCambios.CampoVacio;
            var nuevo = queda ? grupo.Escribir(antes: false) : CatalogoCambios.ContenidoEliminado;
            if (grupo.Registro is null)
            {
                // Volver a guardar lo mismo no es un cambio.
                if ((!habia && !queda) || anterior == nuevo) continue;
                grupo.Registro = new RegistroCambio
                {
                    IdUsuario = ObtenerActor(),
                    TituloCambio = grupo.Titulo.Length > LargoTitulo
                        ? grupo.Titulo[..(LargoTitulo - 1)] + "…"
                        : grupo.Titulo,
                    FechaHora = DateTime.UtcNow
                };
                db.Add(grupo.Registro);
            }

            grupo.Registro.TipoCambio = grupo.Tipo ?? CatalogoCambios.Clasificar(habia, queda);
            grupo.Registro.DetalleCambio = nuevo;
            grupo.Registro.DatoAnterior = anterior;
        }
    }

    private int ObtenerActor() =>
        _idActor
        ?? (int.TryParse(http.HttpContext?.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? id
            : throw new UsuarioServiceException(
                StatusCodes.Status401Unauthorized,
                "Inicia sesión para guardar cambios."));

    private async Task AgregarCamposAsync(
        Lote lote,
        EntityEntry entrada,
        CampoAuditado[] campos,
        HashSet<Grupo> afectados)
    {
        var tipo = entrada.Metadata.ClrType;
        if (entrada.State == EntityState.Added)
        {
            var creacion = await ObtenerCreacionAsync(lote, entrada);
            afectados.Add(creacion);
            for (var i = 0; i < campos.Length; i++)
            {
                if (campos[i].Seccion == CatalogoCambios.SeccionContrasena) continue;
                var valor = await lote.FormatearAsync(campos[i].Propiedad, Actual(entrada)(campos[i].Propiedad));
                creacion.AnotarTexto((entrada.Entity, campos[i].Propiedad), new(0, i, 0, 0),
                    null, valor, campos[i].Etiqueta ?? campos[i].Seccion);
            }
            return;
        }

        var eliminado = entrada.State == EntityState.Deleted;
        for (var i = 0; i < campos.Length; i++)
        {
            var campo = campos[i];
            var propiedad = entrada.Property(campo.Propiedad);
            if (!eliminado && (!propiedad.IsModified || Equals(propiedad.OriginalValue, propiedad.CurrentValue)))
                continue;

            var esContrasena = campo.Seccion == CatalogoCambios.SeccionContrasena;
            // Al iniciar sesión se puede renovar el cifrado: la contraseña sigue siendo la misma.
            if (esContrasena && entrada.Property(nameof(Usuario.UltimoAcceso)).IsModified) continue;

            var grupo = await ObtenerGrupoAsync(lote, tipo, lote.Id(entrada), campo.Seccion);
            afectados.Add(grupo);
            if (campo.Seccion == CatalogoCambios.SeccionEstado && !eliminado)
                grupo.Tipo = CatalogoCambios.ClasificarEstado(propiedad.OriginalValue, propiedad.CurrentValue);

            var antes = esContrasena
                ? "Contraseña anterior (no se muestra por seguridad)"
                : await lote.FormatearAsync(campo.Propiedad, propiedad.OriginalValue);
            var despues = eliminado ? null
                : esContrasena ? "Contraseña nueva (no se muestra por seguridad)"
                : await lote.FormatearAsync(campo.Propiedad, propiedad.CurrentValue);
            grupo.AnotarTexto((entrada.Entity, campo.Propiedad), new(0, i, 0, 0), antes, despues, campo.Etiqueta);
        }
    }

    private async Task AgregarFilaAsync(
        Lote lote,
        EntityEntry entrada,
        FilaAuditada fila,
        HashSet<Grupo> afectados,
        bool soloAfectados)
    {
        var valores = entrada.State == EntityState.Deleted ? Original(entrada) : Actual(entrada);
        var propio = Lote.Orden(lote.Id(entrada));
        var duenio = valores;
        long? superior = null;
        if (fila.Superior is { } intermedio)
        {
            var id = Convert.ToInt32(valores(intermedio.Clave));
            superior = Lote.Orden(id);
            duenio = await lote.ValoresAsync(intermedio.Tipo, id);
        }

        if (duenio(fila.ClaveDuenio) is not int idDuenio) return;
        var seccion = fila.Seccion(valores);
        Grupo? grupo;
        if (soloAfectados)
        {
            if (!_grupos.TryGetValue(ClaveGrupo(lote, fila.Duenio, idDuenio, seccion), out grupo)
                || !afectados.Contains(grupo)) return;
        }
        else
        {
            grupo = await ObtenerGrupoAsync(lote, fila.Duenio, idDuenio, seccion);
            afectados.Add(grupo);
        }

        var encabezado = grupo.EsCreacion ? seccion : null;
        grupo.Anotar(
            entrada.Entity,
            new(fila.Rango, superior ?? propio, superior is null ? 0 : 1, propio),
            entrada.State == EntityState.Added ? null : await DescribirAsync(Original(entrada)),
            entrada.State == EntityState.Deleted ? null : await DescribirAsync(Actual(entrada)));

        async Task<LineaCambio?> DescribirAsync(Func<string, object?> origen)
        {
            var linea = await fila.Describir(origen, lote);
            return linea.Texto.Length == 0 ? null : linea with { Encabezado = linea.Encabezado ?? encabezado };
        }
    }

    private async Task AgregarEspecialAsync(Lote lote, EntityEntry entrada, HashSet<Grupo> afectados)
    {
        switch (entrada.Entity)
        {
            case PlanAsignatura:
                await AgregarPlanAsignaturaAsync(lote, entrada, afectados);
                break;
            case UsuarioParticipantePlan plan:
                await AgregarAsignacionAsync(lote, entrada, afectados,
                    await lote.DescribirAsync(typeof(PlanEstudio), plan.IdPlan), plan.IdUsuario);
                break;
            case UsuarioParticipanteAsignatura asignatura:
                await AgregarAsignacionAsync(lote, entrada, afectados,
                    await lote.DescribirAsync(typeof(Asignatura), asignatura.IdAsignatura), asignatura.IdUsuario);
                break;
            // El enlace por correo no cambia la cuenta todavía, pero así se sabe quién lo pidió.
            case TokenAutenticacion { TipoToken: TipoTokenAutenticacion.Activacion } token
                when entrada.State == EntityState.Added:
                await AgregarEnlaceAsync(lote, entrada, afectados, token, "Solicitud de activación",
                    TiposCambio.Reactivacion, "Cuenta inactiva", "Se envió el enlace de activación al correo del titular");
                break;
            case TokenAutenticacion { TipoToken: TipoTokenAutenticacion.ResetPassword } token
                when entrada.State == EntityState.Added:
                await AgregarEnlaceAsync(lote, entrada, afectados, token, "Solicitud de cambio de contraseña",
                    TiposCambio.Edicion, "Contraseña vigente (no se muestra por seguridad)",
                    token.Token.StartsWith(RecuperacionContrasenaService.Prefijo)
                        ? "El titular pidió desde el inicio de sesión un código para elegir una contraseña nueva"
                        : "Se envió el enlace para elegir una contraseña nueva al correo del titular");
                break;
        }
    }

    private async Task AgregarPlanAsignaturaAsync(Lote lote, EntityEntry entrada, HashSet<Grupo> afectados)
    {
        var valores = entrada.State == EntityState.Deleted ? Original(entrada) : Actual(entrada);
        var idPlan = (int)valores(nameof(PlanAsignatura.IdPlan))!;
        var nombre = await lote.AsignaturaAsync(valores(nameof(PlanAsignatura.IdAsignatura)));
        // Agregar, mover o quitar una asignatura renumera a las demás: eso va en un solo registro.
        var soloOrden = entrada.State == EntityState.Modified
            && !entrada.Property(nameof(PlanAsignatura.NumeroCiclo)).IsModified
            && !_grupos.ContainsKey(entrada.Entity);
        Grupo grupo;
        if (soloOrden)
        {
            grupo = await ObtenerGrupoAsync(lote, typeof(PlanEstudio), idPlan, "Orden de las asignaturas en el programa");
        }
        else if (!_grupos.TryGetValue(entrada.Entity, out grupo!))
        {
            grupo = new Grupo(
                $"Asignatura {nombre} en el programa {await lote.DescribirAsync(typeof(PlanEstudio), idPlan)}");
            _grupos.Add(entrada.Entity, grupo);
        }

        afectados.Add(grupo);
        grupo.Anotar(
            entrada.Entity,
            new(1, Convert.ToInt64(valores(nameof(PlanAsignatura.NumeroOrden))), 0, 0),
            entrada.State == EntityState.Added ? null : Posicion(Original(entrada)),
            entrada.State == EntityState.Deleted ? null : Posicion(Actual(entrada)));

        LineaCambio Posicion(Func<string, object?> v) => new(null,
            (soloOrden ? $"{nombre}: " : "")
            + $"ciclo {v(nameof(PlanAsignatura.NumeroCiclo))}, orden {v(nameof(PlanAsignatura.NumeroOrden))}");
    }

    private async Task AgregarAsignacionAsync(
        Lote lote,
        EntityEntry entrada,
        HashSet<Grupo> afectados,
        string elemento,
        int idUsuario)
    {
        var usuario = await lote.ValoresAsync(typeof(Usuario), idUsuario);
        var nombre = $"{usuario(nameof(Usuario.NombreCompleto))} ({usuario(nameof(Usuario.Correo))})";
        if (!_grupos.TryGetValue(entrada.Entity, out var grupo))
        {
            grupo = new Grupo($"Asignación {elemento} a {nombre}");
            _grupos.Add(entrada.Entity, grupo);
        }

        const string estado = nameof(UsuarioParticipantePlan.EstadoRegistro);
        if (entrada.State == EntityState.Modified)
            grupo.Tipo = CatalogoCambios.ClasificarEstado(Original(entrada)(estado), Actual(entrada)(estado));
        afectados.Add(grupo);
        grupo.Anotar(
            entrada.Entity,
            default,
            entrada.State == EntityState.Added ? null : Acceso(Original(entrada)),
            entrada.State == EntityState.Deleted ? null : Acceso(Actual(entrada)));

        LineaCambio Acceso(Func<string, object?> v) => new(null, CatalogoCambios.EsEstadoInactivo(v(estado))
            ? "Asignación inactiva: no tiene acceso de edición"
            : "Asignación activa: tiene acceso de edición");
    }

    private async Task AgregarEnlaceAsync(
        Lote lote,
        EntityEntry entrada,
        HashSet<Grupo> afectados,
        TokenAutenticacion token,
        string seccion,
        string tipo,
        string antes,
        string despues)
    {
        var idUsuario = Convert.ToInt32(entrada.Property(nameof(token.IdUsuario)).CurrentValue);
        var grupo = await ObtenerGrupoAsync(lote, typeof(Usuario), idUsuario, seccion);
        grupo.Tipo = tipo;
        afectados.Add(grupo);
        grupo.Anotar(entrada.Entity, default, new(null, antes), new(null, despues));
    }

    // Lo que se guarda junto con un elemento recién creado forma parte de su creación.
    private object ClaveGrupo(Lote lote, Type tipo, int id, string seccion) =>
        lote.Entidad(tipo, id) is { } entidad && _creados.Contains(entidad)
            ? entidad
            : (tipo, id, seccion);

    private async Task<Grupo> ObtenerGrupoAsync(Lote lote, Type tipo, int id, string seccion)
    {
        var clave = ClaveGrupo(lote, tipo, id, seccion);
        if (_grupos.TryGetValue(clave, out var grupo)) return grupo;
        grupo = new Grupo($"{seccion} {await lote.DescribirAsync(tipo, id)}");
        _grupos.Add(clave, grupo);
        return grupo;
    }

    private async Task<Grupo> ObtenerCreacionAsync(Lote lote, EntityEntry entrada)
    {
        if (_grupos.TryGetValue(entrada.Entity, out var grupo)) return grupo;
        grupo = new Grupo($"Creación {await lote.DescribirAsync(entrada.Metadata.ClrType, lote.Id(entrada))}")
        {
            EsCreacion = true
        };
        _grupos.Add(entrada.Entity, grupo);
        return grupo;
    }

    private static Func<string, object?> Original(EntityEntry entrada) =>
        propiedad => entrada.Property(propiedad).OriginalValue;

    private static Func<string, object?> Actual(EntityEntry entrada) =>
        propiedad => entrada.Property(propiedad).CurrentValue;

    private readonly record struct Posicionamiento(int Rango, long Padre, int Nivel, long Propio)
        : IComparable<Posicionamiento>
    {
        public int CompareTo(Posicionamiento otro) =>
            (Rango, Padre, Nivel, Propio).CompareTo((otro.Rango, otro.Padre, otro.Nivel, otro.Propio));
    }

    /// <summary>Contenido de una sección antes y después de la petición.</summary>
    private sealed class Grupo(string titulo)
    {
        private readonly Dictionary<object, Elemento> _elementos = [];

        public string Titulo { get; } = titulo;
        public bool EsCreacion { get; init; }
        public string? Tipo { get; set; }
        public RegistroCambio? Registro { get; set; }

        public void AnotarTexto(object clave, Posicionamiento posicion, string? antes, string? despues, string? etiqueta) =>
            Anotar(clave, posicion,
                antes is null ? null : new(null, antes),
                despues is null ? null : new(null, despues),
                etiqueta);

        // El "antes" es el del primer guardado; el "después", el del último.
        public void Anotar(
            object clave,
            Posicionamiento posicion,
            LineaCambio? antes,
            LineaCambio? despues,
            string? etiqueta = null) =>
            _elementos[clave] = _elementos.TryGetValue(clave, out var previo)
                ? previo with { Despues = despues }
                : new Elemento(posicion, antes, despues, etiqueta);

        public bool TieneContenido(bool antes) =>
            _elementos.Values.Any(item => (antes ? item.Antes : item.Despues) is not null);

        public string Escribir(bool antes)
        {
            var texto = new StringBuilder();
            string? encabezado = null;
            foreach (var item in _elementos.Values.OrderBy(item => item.Posicion))
            {
                var linea = antes ? item.Antes : item.Despues;
                if (linea is null && (item.Etiqueta is null || EsCreacion || (item.Antes ?? item.Despues) is null))
                    continue;
                if (linea?.Encabezado is { Length: > 0 } nuevo && nuevo != encabezado)
                    texto.AppendLine(texto.Length > 0 ? $"\n{nuevo}" : nuevo);
                encabezado = linea?.Encabezado;
                if (item.Etiqueta is not null) texto.Append(item.Etiqueta).Append(": ");
                texto.AppendLine(linea?.Texto ?? "(vacío)");
            }

            return texto.ToString().ReplaceLineEndings("\n").TrimEnd('\n');
        }

        private sealed record Elemento(
            Posicionamiento Posicion,
            LineaCambio? Antes,
            LineaCambio? Despues,
            string? Etiqueta);
    }

    /// <summary>Consultas de un guardado: prefiere lo ya cargado y nunca altera el seguimiento.</summary>
    private sealed class Lote : INombresCambios
    {
        private readonly DbContext _db;
        private readonly Dictionary<(Type, int), string> _descripciones;
        private readonly CancellationToken _cancellationToken;
        private readonly Dictionary<(Type, int), EntityEntry> _porId = [];
        private readonly Dictionary<(Type, int), Func<string, object?>> _cargados = [];

        public Lote(
            DbContext db,
            IEnumerable<EntityEntry> entradas,
            Dictionary<(Type, int), string> descripciones,
            CancellationToken cancellationToken)
        {
            _db = db;
            _descripciones = descripciones;
            _cancellationToken = cancellationToken;
            foreach (var entrada in entradas)
            {
                if (entrada.Metadata.FindPrimaryKey()!.Properties.Count == 1)
                    _porId[(entrada.Metadata.ClrType, Id(entrada))] = entrada;
            }
        }

        public int Id(EntityEntry entrada) => Convert.ToInt32(
            entrada.Property(entrada.Metadata.FindPrimaryKey()!.Properties[0].Name).CurrentValue);

        // Los id provisionales de EF son negativos y crecientes: van después de los reales.
        public static long Orden(int id) => id < 0 ? id + (1L << 33) : id;

        public object? Entidad(Type tipo, int id) =>
            _porId.TryGetValue((tipo, id), out var entrada) ? entrada.Entity : null;

        public async Task<Func<string, object?>> ValoresAsync(Type tipo, int id)
        {
            if (_porId.TryGetValue((tipo, id), out var entrada))
                return entrada.State == EntityState.Added ? Actual(entrada) : Original(entrada);
            if (_cargados.TryGetValue((tipo, id), out var valores)) return valores;

            object? entidad = tipo.Name switch
            {
                nameof(Sede) => await CargarAsync<Sede>(id),
                nameof(Facultad) => await CargarAsync<Facultad>(id),
                nameof(Carrera) => await CargarAsync<Carrera>(id),
                nameof(Rol) => await CargarAsync<Rol>(id),
                nameof(Usuario) => await CargarAsync<Usuario>(id),
                nameof(PlanEstudio) => await CargarAsync<PlanEstudio>(id),
                nameof(Asignatura) => await CargarAsync<Asignatura>(id),
                nameof(ObjetivoCarrera) => await CargarAsync<ObjetivoCarrera>(id),
                nameof(PerfilCurricular) => await CargarAsync<PerfilCurricular>(id),
                nameof(MatrizCongruencia) => await CargarAsync<MatrizCongruencia>(id),
                nameof(ActividadesArea) => await CargarAsync<ActividadesArea>(id),
                nameof(UnidadDidactica) => await CargarAsync<UnidadDidactica>(id),
                _ => throw new InvalidOperationException($"No se puede consultar {tipo.Name} para la auditoría.")
            };
            return _cargados[(tipo, id)] = propiedad =>
                entidad is null ? null : tipo.GetProperty(propiedad)!.GetValue(entidad);
        }

        private Task<T?> CargarAsync<T>(int id) where T : class
        {
            var clave = _db.Model.FindEntityType(typeof(T))!.FindPrimaryKey()!.Properties[0].Name;
            return _db.Set<T>().AsNoTracking().IgnoreQueryFilters()
                .FirstOrDefaultAsync(item => EF.Property<int>(item, clave) == id, _cancellationToken);
        }

        /// <summary>Complemento del título: "del plan de estudio de...", "de la asignatura...".</summary>
        public async Task<string> DescribirAsync(Type tipo, int id)
        {
            if (_descripciones.TryGetValue((tipo, id), out var descripcion)) return descripcion;
            var v = await ValoresAsync(tipo, id);
            descripcion = tipo.Name switch
            {
                nameof(Sede) => $"de la sede {v(nameof(Sede.NombreSede))}",
                nameof(Facultad) => $"de la {await FacultadAsync(id)}",
                nameof(Carrera) => $"de la carrera {v(nameof(Carrera.NombreCarrera))}"
                    + await EnFacultadAsync(v(nameof(Carrera.IdFacultad))),
                nameof(Usuario) => $"de la cuenta de {v(nameof(Usuario.NombreCompleto))}"
                    + await EnFacultadAsync(v(nameof(Usuario.IdFacultad))),
                nameof(Asignatura) =>
                    $"de la asignatura {v(nameof(Asignatura.CodigoAsignatura))} · {v(nameof(Asignatura.NombreAsignatura))}"
                    + await EnFacultadAsync(v(nameof(Asignatura.IdFacultad))),
                nameof(PlanEstudio) => await DescribirPlanAsync(v),
                _ => throw new InvalidOperationException($"{tipo.Name} no tiene título en la auditoría.")
            };
            return _descripciones[(tipo, id)] = descripcion;
        }

        private async Task<string> DescribirPlanAsync(Func<string, object?> plan)
        {
            var carrera = await ValoresAsync(typeof(Carrera), (int)plan(nameof(PlanEstudio.IdCarrera))!);
            return $"del plan de estudio de {carrera(nameof(Carrera.NombreCarrera))} "
                + $"({plan(nameof(PlanEstudio.CicloInicio))} a {plan(nameof(PlanEstudio.CicloFin))})"
                + await EnFacultadAsync(carrera(nameof(Carrera.IdFacultad)));
        }

        private async Task<string> EnFacultadAsync(object? id) =>
            id is int idFacultad ? $", {await FacultadAsync(idFacultad)}" : "";

        // Hay facultades con el mismo nombre en sedes distintas: siempre se indica la sede.
        private async Task<string> FacultadAsync(int id)
        {
            var facultad = await ValoresAsync(typeof(Facultad), id);
            var nombre = facultad(nameof(Facultad.NombreFacultad)) as string ?? "sin nombre";
            var sede = facultad(nameof(Facultad.IdSede)) is int idSede
                ? (await ValoresAsync(typeof(Sede), idSede))(nameof(Sede.NombreSede))
                : null;
            return (nombre.StartsWith("Facultad", StringComparison.OrdinalIgnoreCase) ? nombre : $"Facultad de {nombre}")
                + (sede is null ? "" : $" ({sede})");
        }

        public async Task<string?> FormatearAsync(string propiedad, object? valor) => (propiedad, valor) switch
        {
            (nameof(Carrera.IdFacultad), int id) => await FacultadAsync(id),
            (nameof(Facultad.IdSede), int id) =>
                (await ValoresAsync(typeof(Sede), id))(nameof(Sede.NombreSede)) as string,
            (nameof(PlanEstudio.IdCarrera), int id) =>
                (await ValoresAsync(typeof(Carrera), id))(nameof(Carrera.NombreCarrera)) as string,
            (nameof(Usuario.IdRol), int id) =>
                (await ValoresAsync(typeof(Rol), id))(nameof(Rol.NombreRol)) as string,
            _ => CatalogoCambios.Formatear(valor)
        };

        public async Task<string> AsignaturaAsync(object? id)
        {
            var asignatura = await ValoresAsync(typeof(Asignatura), Convert.ToInt32(id));
            return $"{asignatura(nameof(Asignatura.CodigoAsignatura))} · {asignatura(nameof(Asignatura.NombreAsignatura))}";
        }

        public async Task<string> ObjetivoAsync(object? id) =>
            (await ValoresAsync(typeof(ObjetivoCarrera), Convert.ToInt32(id)))(
                nameof(ObjetivoCarrera.DescripcionObjetivo)) as string ?? "";
    }
}
