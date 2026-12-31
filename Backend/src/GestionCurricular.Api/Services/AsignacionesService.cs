using GestionCurricular.Api.Contracts;
using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Api.Services;

/// <summary>
/// Administra qué usuarios pueden editar planes y asignaturas existentes de su facultad.
/// Las consultas usan IgnoreQueryFilters porque aquí también se ven las asignaciones inactivas.
/// </summary>
public sealed class AsignacionesService(
    GestionCurricularDbContext db,
    CodigosDesactivacionService codigos)
{
    public const string TipoPlanes = "planes";
    public const string TipoAsignaturas = "asignaturas";

    public async Task<IReadOnlyList<AsignacionResponse>> ListarAsync(
        int idActor,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerActorAsync(idActor, cancellationToken);
        var asignaciones = (await ConsultarPlanesAsync(null, cancellationToken))
            .Concat(await ConsultarAsignaturasAsync(null, cancellationToken));

        return asignaciones
            .Where(item => EnAlcance(actor, item))
            .OrderBy(item => item.Codigo, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.NombreUsuario, StringComparer.OrdinalIgnoreCase)
            .Select(item => new AsignacionResponse(
                item.IdAsignacion,
                item.Tipo,
                item.IdElemento,
                item.Codigo,
                item.Nombre,
                item.IdFacultad,
                item.NombreFacultad ?? "Sin facultad",
                item.NombreSede ?? "Sin sede",
                item.IdUsuario,
                item.NombreUsuario,
                item.Correo,
                item.Rol ?? string.Empty,
                item.Vigente ? "activa" : "inactiva"))
            .ToArray();
    }

    public async Task<AsignacionesOpcionesResponse> ObtenerOpcionesAsync(
        int idActor,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerActorAsync(idActor, cancellationToken);
        int? facultad = ReglasAsignacion.EsSuperUsuario(actor.Rol.NombreRol) ? null : actor.IdFacultad;

        var facultades = await db.Facultades.AsNoTracking()
            .Where(item => item.EstadoRegistro == EstadoRegistro.Activo
                && item.Sede.EstadoRegistro == EstadoRegistro.Activo
                && (facultad == null || item.IdFacultad == facultad))
            .OrderBy(item => item.NombreFacultad)
            .Select(item => new FacultadAsignacionOpcionResponse(
                item.IdFacultad,
                item.NombreFacultad,
                item.Sede.NombreSede))
            .ToListAsync(cancellationToken);
        var idsFacultades = facultades.Select(item => item.IdFacultad).ToHashSet();

        var usuarios = (await db.Usuarios.AsNoTracking()
                .Include(item => item.Rol)
                .Where(item => item.EstadoCuenta == EstadoCuenta.Activo && item.IdFacultad != null)
                .OrderBy(item => item.NombreCompleto)
                .ToListAsync(cancellationToken))
            .Where(item => idsFacultades.Contains(item.IdFacultad!.Value) && PuedeGestionar(actor, item))
            .Select(item => new UsuarioAsignacionOpcionResponse(
                item.IdUsuario,
                item.NombreCompleto,
                item.Correo,
                item.Rol.NombreRol ?? string.Empty,
                item.IdFacultad!.Value))
            .ToArray();

        var planes = (await PlanesAsignables()
                .Where(item => facultad == null || item.Carrera.IdFacultad == facultad)
                .OrderBy(item => item.Carrera.NombreCarrera)
                .ThenBy(item => item.CicloInicio)
                .Select(item => new
                {
                    item.IdPlan,
                    item.CicloInicio,
                    item.CicloFin,
                    item.Carrera.NombreCarrera,
                    item.Carrera.IdFacultad
                })
                .ToListAsync(cancellationToken))
            .Select(item => new ElementoAsignacionOpcionResponse(
                item.IdPlan,
                CodigoPlan(item.IdPlan),
                NombrePlan(item.NombreCarrera, item.CicloInicio, item.CicloFin),
                item.IdFacultad))
            .ToArray();

        var asignaturas = await AsignaturasAsignables()
            .Where(item => facultad == null || item.IdFacultad == facultad)
            .OrderBy(item => item.NombreAsignatura)
            .Select(item => new ElementoAsignacionOpcionResponse(
                item.IdAsignatura,
                item.CodigoAsignatura,
                item.NombreAsignatura,
                item.IdFacultad!.Value))
            .ToListAsync(cancellationToken);

        return new AsignacionesOpcionesResponse(facultades, usuarios, planes, asignaturas);
    }

    public async Task<CrearAsignacionesResponse> CrearAsync(
        int idActor,
        CrearAsignacionesRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerActorAsync(idActor, cancellationToken);
        var idsUsuarios = request.IdsUsuarios.Distinct().ToArray();
        var idsPlanes = request.IdsPlanes.Distinct().ToArray();
        var idsAsignaturas = request.IdsAsignaturas.Distinct().ToArray();
        if (idsUsuarios.Length == 0 || (idsPlanes.Length == 0 && idsAsignaturas.Length == 0))
            throw Invalida("Selecciona usuarios y al menos un plan o una asignatura.");

        var usuarios = await db.Usuarios.AsNoTracking()
            .Include(item => item.Rol)
            .Where(item => idsUsuarios.Contains(item.IdUsuario)
                && item.EstadoCuenta == EstadoCuenta.Activo)
            .ToListAsync(cancellationToken);
        if (usuarios.Count != idsUsuarios.Length || usuarios.Any(item => !PuedeGestionar(actor, item)))
            throw Invalida("Uno o más destinatarios no están activos o no puedes asignarles planes ni asignaturas.");

        var facultadesPlanes = await PlanesAsignables()
            .Where(item => idsPlanes.Contains(item.IdPlan))
            .Select(item => item.Carrera.IdFacultad)
            .ToListAsync(cancellationToken);
        var facultadesAsignaturas = await AsignaturasAsignables()
            .Where(item => idsAsignaturas.Contains(item.IdAsignatura))
            .Select(item => item.IdFacultad!.Value)
            .ToListAsync(cancellationToken);
        if (facultadesPlanes.Count != idsPlanes.Length)
            throw Invalida("Uno o más planes no existen o están inactivos.");
        if (facultadesAsignaturas.Count != idsAsignaturas.Length)
            throw Invalida("Una o más asignaturas no existen o están inactivas.");

        // Cada usuario recibe todos los elementos, así que todo debe ser de una única facultad.
        var facultades = usuarios.Select(item => item.IdFacultad!.Value)
            .Concat(facultadesPlanes)
            .Concat(facultadesAsignaturas)
            .Distinct();
        if (facultades.Count() != 1)
            throw Invalida("Los planes y asignaturas solo pueden asignarse a usuarios de su misma facultad.");

        var creadas = 0;
        var reactivadas = 0;
        var existentes = 0;

        var planesPrevios = await db.UsuariosParticipantesPlan.IgnoreQueryFilters()
            .Where(item => idsUsuarios.Contains(item.IdUsuario) && idsPlanes.Contains(item.IdPlan))
            .ToDictionaryAsync(item => (item.IdUsuario, item.IdPlan), cancellationToken);
        var asignaturasPrevias = await db.UsuariosParticipantesAsignatura.IgnoreQueryFilters()
            .Where(item => idsUsuarios.Contains(item.IdUsuario)
                && idsAsignaturas.Contains(item.IdAsignatura))
            .ToDictionaryAsync(item => (item.IdUsuario, item.IdAsignatura), cancellationToken);

        foreach (var idUsuario in idsUsuarios)
        {
            foreach (var idPlan in idsPlanes)
            {
                if (!planesPrevios.TryGetValue((idUsuario, idPlan), out var previa))
                {
                    db.UsuariosParticipantesPlan.Add(new UsuarioParticipantePlan
                    {
                        IdUsuario = idUsuario,
                        IdPlan = idPlan,
                        EstadoRegistro = EstadoRegistro.Activo
                    });
                    creadas++;
                }
                else if (previa.EstadoRegistro == EstadoRegistro.Activo)
                {
                    existentes++;
                }
                else
                {
                    previa.EstadoRegistro = EstadoRegistro.Activo;
                    reactivadas++;
                }
            }

            foreach (var idAsignatura in idsAsignaturas)
            {
                if (!asignaturasPrevias.TryGetValue((idUsuario, idAsignatura), out var previa))
                {
                    db.UsuariosParticipantesAsignatura.Add(new UsuarioParticipanteAsignatura
                    {
                        IdUsuario = idUsuario,
                        IdAsignatura = idAsignatura,
                        EstadoRegistro = EstadoRegistro.Activo
                    });
                    creadas++;
                }
                else if (previa.EstadoRegistro == EstadoRegistro.Activo)
                {
                    existentes++;
                }
                else
                {
                    previa.EstadoRegistro = EstadoRegistro.Activo;
                    reactivadas++;
                }
            }
        }

        await db.SaveChangesAsync(cancellationToken);
        return new CrearAsignacionesResponse(creadas, reactivadas, existentes);
    }

    public async Task SolicitarCodigoAsync(
        int idActor,
        string tipo,
        int idAsignacion,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerActorAsync(idActor, cancellationToken);
        var asignacion = await ObtenerAsignacionAsync(actor, tipo, idAsignacion, cancellationToken);
        if (!asignacion.Vigente) throw YaInactiva();

        await codigos.SolicitarAsync(
            actor,
            Prefijo(tipo, idAsignacion),
            "asignación",
            $"{asignacion.Codigo} · {asignacion.Nombre} de {asignacion.NombreUsuario}",
            cancellationToken);
    }

    public async Task DesactivarAsync(
        int idActor,
        string tipo,
        int idAsignacion,
        string codigo,
        CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        var actor = await ObtenerActorAsync(idActor, cancellationToken);
        var asignacion = await ObtenerAsignacionAsync(actor, tipo, idAsignacion, cancellationToken);
        if (!asignacion.Vigente) throw YaInactiva();

        var prefijo = Prefijo(tipo, idAsignacion);
        await codigos.ConsumirAsync(idActor, prefijo, codigo, cancellationToken);
        await CambiarEstadoAsync(tipo, idAsignacion, EstadoRegistro.Inactivo, cancellationToken);
        await codigos.InvalidarAsync(prefijo, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    public async Task ActivarAsync(
        int idActor,
        string tipo,
        int idAsignacion,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerActorAsync(idActor, cancellationToken);
        var asignacion = await ObtenerAsignacionAsync(actor, tipo, idAsignacion, cancellationToken);

        // Reactivar exige lo mismo que crear: cuenta, elemento y facultad vigentes.
        var usuarioActivo = await db.Usuarios.AnyAsync(item =>
            item.IdUsuario == asignacion.IdUsuario && item.EstadoCuenta == EstadoCuenta.Activo,
            cancellationToken);
        if (!usuarioActivo)
            throw Conflicto("No se puede reactivar: la cuenta del usuario está inactiva.");
        var elementoActivo = tipo == TipoPlanes
            ? await PlanesAsignables().AnyAsync(item => item.IdPlan == asignacion.IdElemento, cancellationToken)
            : await AsignaturasAsignables().AnyAsync(
                item => item.IdAsignatura == asignacion.IdElemento, cancellationToken);
        if (!elementoActivo)
            throw Conflicto("No se puede reactivar: el plan o la asignatura está inactivo.");
        if (asignacion.IdFacultad != asignacion.IdFacultadUsuario)
            throw Conflicto("No se puede reactivar: el usuario ya no pertenece a la facultad del plan o asignatura.");

        await CambiarEstadoAsync(tipo, idAsignacion, EstadoRegistro.Activo, cancellationToken);
    }

    private IQueryable<PlanEstudio> PlanesAsignables() =>
        db.PlanesEstudio.AsNoTracking().Where(plan =>
            (plan.EstadoPlan == null || plan.EstadoPlan != EstadoPlanEstudio.Desactivado)
            && plan.Carrera.EstadoRegistro == EstadoRegistro.Activo
            && plan.Carrera.Facultad.EstadoRegistro == EstadoRegistro.Activo
            && plan.Carrera.Facultad.Sede.EstadoRegistro == EstadoRegistro.Activo);

    private IQueryable<Asignatura> AsignaturasAsignables() =>
        db.Asignaturas.AsNoTracking().Where(asignatura =>
            asignatura.EstadoAsignatura == EstadoAsignatura.Activo
            && asignatura.IdFacultad != null
            && asignatura.Facultad!.EstadoRegistro == EstadoRegistro.Activo
            && asignatura.Facultad.Sede.EstadoRegistro == EstadoRegistro.Activo);

    private async Task<List<AsignacionInterna>> ConsultarPlanesAsync(
        int? idAsignacion,
        CancellationToken cancellationToken) =>
        (await db.UsuariosParticipantesPlan.IgnoreQueryFilters().AsNoTracking()
            .Where(item => idAsignacion == null || item.IdUsuarioParticipantePlan == idAsignacion)
            .Select(item => new
            {
                item.IdUsuarioParticipantePlan,
                item.IdPlan,
                item.PlanEstudio.CicloInicio,
                item.PlanEstudio.CicloFin,
                item.PlanEstudio.Carrera.NombreCarrera,
                item.PlanEstudio.Carrera.IdFacultad,
                item.PlanEstudio.Carrera.Facultad.NombreFacultad,
                item.PlanEstudio.Carrera.Facultad.Sede.NombreSede,
                item.IdUsuario,
                item.Usuario.NombreCompleto,
                item.Usuario.Correo,
                item.Usuario.Rol.NombreRol,
                IdFacultadUsuario = item.Usuario.IdFacultad,
                item.EstadoRegistro
            })
            .ToListAsync(cancellationToken))
        .Select(item => new AsignacionInterna(
            item.IdUsuarioParticipantePlan,
            TipoPlanes,
            item.IdPlan,
            CodigoPlan(item.IdPlan),
            NombrePlan(item.NombreCarrera, item.CicloInicio, item.CicloFin),
            item.IdFacultad,
            item.NombreFacultad,
            item.NombreSede,
            item.IdUsuario,
            item.NombreCompleto,
            item.Correo,
            item.NombreRol,
            item.IdFacultadUsuario,
            item.EstadoRegistro))
        .ToList();

    private async Task<List<AsignacionInterna>> ConsultarAsignaturasAsync(
        int? idAsignacion,
        CancellationToken cancellationToken) =>
        (await db.UsuariosParticipantesAsignatura.IgnoreQueryFilters().AsNoTracking()
            .Where(item => idAsignacion == null || item.IdUsuarioParticipanteAsignatura == idAsignacion)
            .Select(item => new
            {
                item.IdUsuarioParticipanteAsignatura,
                item.IdAsignatura,
                item.Asignatura.CodigoAsignatura,
                item.Asignatura.NombreAsignatura,
                item.Asignatura.IdFacultad,
                NombreFacultad = (string?)item.Asignatura.Facultad!.NombreFacultad,
                NombreSede = (string?)item.Asignatura.Facultad.Sede.NombreSede,
                item.IdUsuario,
                item.Usuario.NombreCompleto,
                item.Usuario.Correo,
                item.Usuario.Rol.NombreRol,
                IdFacultadUsuario = item.Usuario.IdFacultad,
                item.EstadoRegistro
            })
            .ToListAsync(cancellationToken))
        .Select(item => new AsignacionInterna(
            item.IdUsuarioParticipanteAsignatura,
            TipoAsignaturas,
            item.IdAsignatura,
            item.CodigoAsignatura,
            item.NombreAsignatura,
            item.IdFacultad,
            item.NombreFacultad,
            item.NombreSede,
            item.IdUsuario,
            item.NombreCompleto,
            item.Correo,
            item.NombreRol,
            item.IdFacultadUsuario,
            item.EstadoRegistro))
        .ToList();

    private async Task<AsignacionInterna> ObtenerAsignacionAsync(
        Usuario actor,
        string tipo,
        int idAsignacion,
        CancellationToken cancellationToken)
    {
        var asignacion = (tipo switch
        {
            TipoPlanes => await ConsultarPlanesAsync(idAsignacion, cancellationToken),
            TipoAsignaturas => await ConsultarAsignaturasAsync(idAsignacion, cancellationToken),
            _ => []
        }).FirstOrDefault();
        return asignacion is not null && EnAlcance(actor, asignacion)
            ? asignacion
            : throw new UsuarioServiceException(
                StatusCodes.Status404NotFound,
                "No se encontró la asignación.");
    }

    private async Task CambiarEstadoAsync(
        string tipo,
        int idAsignacion,
        EstadoRegistro estado,
        CancellationToken cancellationToken)
    {
        if (tipo == TipoPlanes)
        {
            var asignacion = await db.UsuariosParticipantesPlan.IgnoreQueryFilters()
                .FirstAsync(item => item.IdUsuarioParticipantePlan == idAsignacion, cancellationToken);
            asignacion.EstadoRegistro = estado;
        }
        else
        {
            var asignacion = await db.UsuariosParticipantesAsignatura.IgnoreQueryFilters()
                .FirstAsync(item => item.IdUsuarioParticipanteAsignatura == idAsignacion, cancellationToken);
            asignacion.EstadoRegistro = estado;
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<Usuario> ObtenerActorAsync(int idActor, CancellationToken cancellationToken)
    {
        var actor = await db.Usuarios.AsNoTracking()
            .Include(item => item.Rol)
            .Include(item => item.Facultad!).ThenInclude(item => item.Sede)
            .FirstOrDefaultAsync(item =>
                item.IdUsuario == idActor && item.EstadoCuenta == EstadoCuenta.Activo,
                cancellationToken);
        var autorizado = actor is not null
            && (ReglasAsignacion.EsSuperUsuario(actor.Rol.NombreRol)
                || (ReglasAsignacion.EsAdministrador(actor.Rol.NombreRol)
                    && actor.Facultad?.EstadoRegistro == EstadoRegistro.Activo
                    && actor.Facultad.Sede.EstadoRegistro == EstadoRegistro.Activo));
        return autorizado
            ? actor!
            : throw new UsuarioServiceException(
                StatusCodes.Status403Forbidden,
                "No tienes permiso para gestionar asignaciones.");
    }

    // El superusuario ve todo; el administrador, solo lo que él mismo podría asignar.
    private static bool EnAlcance(Usuario actor, AsignacionInterna asignacion) =>
        ReglasAsignacion.EsSuperUsuario(actor.Rol.NombreRol)
        || (asignacion.IdFacultad == actor.IdFacultad
            && ReglasAsignacion.PuedeGestionar(
                actor.Rol.NombreRol, actor.IdFacultad, asignacion.Rol, asignacion.IdFacultadUsuario));

    private static bool PuedeGestionar(Usuario actor, Usuario destino) =>
        ReglasAsignacion.PuedeGestionar(
            actor.Rol.NombreRol, actor.IdFacultad, destino.Rol.NombreRol, destino.IdFacultad);

    private static string Prefijo(string tipo, int idAsignacion) => $"asignacion-{tipo}:{idAsignacion}:";

    private static string CodigoPlan(int idPlan) => $"Plan {idPlan}";

    private static string NombrePlan(string carrera, string cicloInicio, string cicloFin) =>
        $"{carrera} ({cicloInicio}–{cicloFin})";

    private static UsuarioServiceException Invalida(string mensaje) =>
        new(StatusCodes.Status400BadRequest, mensaje);

    private static UsuarioServiceException Conflicto(string mensaje) =>
        new(StatusCodes.Status409Conflict, mensaje);

    private static UsuarioServiceException YaInactiva() =>
        Conflicto("La asignación ya está desactivada.");

    private sealed record AsignacionInterna(
        int IdAsignacion,
        string Tipo,
        int IdElemento,
        string Codigo,
        string Nombre,
        int? IdFacultad,
        string? NombreFacultad,
        string? NombreSede,
        int IdUsuario,
        string NombreUsuario,
        string Correo,
        string? Rol,
        int? IdFacultadUsuario,
        EstadoRegistro EstadoRegistro)
    {
        // Misma condición que el filtro global del DbContext que otorga el acceso.
        public bool Vigente => EstadoRegistro == EstadoRegistro.Activo
            && IdFacultad is not null
            && IdFacultad == IdFacultadUsuario;
    }
}
