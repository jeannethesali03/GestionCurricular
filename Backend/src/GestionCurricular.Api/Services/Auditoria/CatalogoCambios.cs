using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using GestionCurricular.Domain.Entities;

namespace GestionCurricular.Api.Services.Auditoria;

public static class TiposCambio
{
    public const string Insercion = "Inserción";
    public const string Edicion = "Edición";
    public const string Eliminacion = "Eliminación";
    public const string Desactivacion = "Desactivación";
    public const string Reactivacion = "Reactivación";
}

/// <summary>Campo de un elemento principal. Sin etiqueta, el texto se guarda tal cual.</summary>
public sealed record CampoAuditado(string Propiedad, string Seccion, string? Etiqueta = null);

/// <summary>Línea del contenido de una sección; las seguidas con igual encabezado se agrupan.</summary>
public sealed record LineaCambio(string? Encabezado, string Texto);

/// <summary>
/// Elemento de una lista (objetivos, unidades...) que forma parte de una sección.
/// <c>Superior</c> indica el registro intermedio cuando no cuelga directamente del dueño.
/// </summary>
public sealed record FilaAuditada(
    Type Duenio,
    string ClaveDuenio,
    Func<Func<string, object?>, string> Seccion,
    Func<Func<string, object?>, INombresCambios, Task<LineaCambio>> Describir,
    (Type Tipo, string Clave)? Superior = null,
    int Rango = 1);

public interface INombresCambios
{
    Task<string> AsignaturaAsync(object? id);
    Task<string> ObjetivoAsync(object? id);
}

/// <summary>
/// Todos los títulos posibles del registro de cambios. Una entidad o propiedad nueva debe
/// declararse aquí o como ignorada: CatalogoCambiosTests falla si falta alguna.
/// </summary>
public static class CatalogoCambios
{
    public const string CampoVacio = "El campo estaba vacío";
    public const string ContenidoEliminado = "El contenido fue eliminado";
    public const string SeccionEstado = "Estado";
    public const string SeccionContrasena = "Contraseña";

    private const string Generalidades = "Generalidades";
    private const string Datos = "Datos";
    private const string Orientaciones = "Orientaciones metodológicas";
    private const string Permanencia = "Condiciones y requisitos de permanencia y graduación";
    private const string Estructura = "Estructura y normativa curricular";
    private const string Absorcion = "Plan de absorción";
    private const string Matriz = "Matriz de congruencia";
    private const string Actividades = "Programación de actividades";
    private const string Unidades = "Unidades didácticas";
    private const string Prerrequisitos = "Prerrequisitos";

    public static readonly IReadOnlyDictionary<string, string> SeccionesPlan = new Dictionary<string, string>
    {
        ["generalidades-carrera"] = Generalidades,
        ["fundamentacion"] = "Fundamentación",
        ["justificacion"] = "Justificación",
        ["objetivos-carrera"] = "Objetivos",
        ["perfil-ingreso"] = "Perfil de ingreso",
        ["perfil-profesional"] = "Perfil profesional",
        ["estructura-curricular"] = Estructura,
        ["programas-asignatura"] = "Programas de cada asignatura",
        ["materiales"] = "Materiales didácticos",
        ["practicas"] = "Servicio social y prácticas profesionales",
        ["orientaciones"] = Orientaciones,
        ["evaluacion-aprendizajes"] = "Evaluación de los aprendizajes",
        ["permanencia"] = Permanencia,
        ["tematica-ley"] = "Abordaje de temática de ley",
        ["plan-absorcion"] = Absorcion,
        ["programacion-actividades"] = Actividades,
        ["matriz-congruencia"] = Matriz
    };

    public static readonly IReadOnlyDictionary<Type, CampoAuditado[]> Campos = new Dictionary<Type, CampoAuditado[]>
    {
        [typeof(Sede)] =
        [
            new(nameof(Sede.NombreSede), Datos, "Nombre"),
            new(nameof(Sede.Direccion), Datos, "Dirección"),
            new(nameof(Sede.Telefono), Datos, "Teléfono"),
            new(nameof(Sede.EstadoRegistro), SeccionEstado, "Estado")
        ],
        [typeof(Facultad)] =
        [
            new(nameof(Facultad.NombreFacultad), Datos, "Nombre"),
            new(nameof(Facultad.IdSede), Datos, "Sede"),
            new(nameof(Facultad.Decano), Datos, "Decano"),
            new(nameof(Facultad.DescripcionFacultad), Datos, "Descripción"),
            new(nameof(Facultad.EstadoRegistro), SeccionEstado, "Estado")
        ],
        [typeof(Carrera)] =
        [
            new(nameof(Carrera.NombreCarrera), Datos, "Nombre"),
            new(nameof(Carrera.IdFacultad), Datos, "Facultad"),
            new(nameof(Carrera.EstadoRegistro), SeccionEstado, "Estado")
        ],
        [typeof(Usuario)] =
        [
            new(nameof(Usuario.NombreCompleto), Datos, "Nombre completo"),
            new(nameof(Usuario.Correo), Datos, "Correo"),
            new(nameof(Usuario.IdRol), Datos, "Rol"),
            new(nameof(Usuario.IdFacultad), Datos, "Facultad"),
            new(nameof(Usuario.GradoAcademico), Datos, "Grado académico"),
            new(nameof(Usuario.ExperienciaEducacionSuperior), Datos, "Años de experiencia en educación superior"),
            new(nameof(Usuario.Password), SeccionContrasena),
            new(nameof(Usuario.EstadoCuenta), SeccionEstado, "Estado")
        ],
        [typeof(PlanEstudio)] =
        [
            new(nameof(PlanEstudio.IdCarrera), Generalidades, "Carrera"),
            new(nameof(PlanEstudio.TituloOtorgar), Generalidades, "Título a otorgar"),
            new(nameof(PlanEstudio.Modalidad), Generalidades, "Modalidad"),
            new(nameof(PlanEstudio.CicloInicio), Generalidades, "Ciclo de inicio"),
            new(nameof(PlanEstudio.CicloFin), Generalidades, "Ciclo de finalización"),
            new(nameof(PlanEstudio.DuracionSemanas), Generalidades, "Duración en semanas"),
            new(nameof(PlanEstudio.RequisitosIngreso), Generalidades, "Requisitos de ingreso"),
            new(nameof(PlanEstudio.FechaAprobacion), Generalidades, "Fecha de aprobación"),
            new(nameof(PlanEstudio.Fundamentacion), "Fundamentación"),
            new(nameof(PlanEstudio.Justificacion), "Justificación"),
            new(nameof(PlanEstudio.Diagnostico), "Diagnóstico"),
            new(nameof(PlanEstudio.PoliticasImplementacion), "Políticas de implementación"),
            new(nameof(PlanEstudio.RequisitosServicioSocial), "Requisitos de servicio social"),
            new(nameof(PlanEstudio.ServicioSocialPracticasProfesionales), "Servicio social y prácticas profesionales"),
            new(nameof(PlanEstudio.ImagenPensum), Estructura, "Imagen de la malla curricular"),
            new(nameof(PlanEstudio.AsignaturasCicloExtraordinario), Estructura, "Asignaturas en ciclo extraordinario"),
            new(nameof(PlanEstudio.IngresosEquivalenciasExtranjero), Estructura, "Ingresos y equivalencias del extranjero"),
            new(nameof(PlanEstudio.EquivalenciaCreditosUvs), Estructura, "Equivalencia de créditos y UV"),
            new(nameof(PlanEstudio.OrientacionMetodologicaTexto), Orientaciones, "Descripción general"),
            new(nameof(PlanEstudio.RequisitosPermanenciaGraduacionTexto), Permanencia, "Descripción general"),
            new(nameof(PlanEstudio.PoliticasAbsorcion), Absorcion, "Políticas"),
            new(nameof(PlanEstudio.JustificacionAbsorcion), Absorcion, "Justificación"),
            new(nameof(PlanEstudio.EstadoPlan), SeccionEstado, "Estado")
        ],
        [typeof(Asignatura)] =
        [
            new(nameof(Asignatura.NombreAsignatura), Generalidades, "Nombre"),
            new(nameof(Asignatura.CodigoAsignatura), Generalidades, "Código"),
            new(nameof(Asignatura.IdFacultad), Generalidades, "Facultad"),
            new(nameof(Asignatura.AreaFormacion), Generalidades, "Área de formación"),
            new(nameof(Asignatura.Modalidad), Generalidades, "Modalidad"),
            new(nameof(Asignatura.HorasCiclo), Generalidades, "Horas por ciclo"),
            new(nameof(Asignatura.HorasSemana), Generalidades, "Horas teóricas por semana"),
            new(nameof(Asignatura.HorasPracticas), Generalidades, "Horas prácticas"),
            new(nameof(Asignatura.DuracionCicloSemana), Generalidades, "Duración del ciclo en semanas"),
            new(nameof(Asignatura.DuracionHoraClase), Generalidades, "Duración de la hora clase"),
            new(nameof(Asignatura.UnidadesValorativas), Generalidades, "Unidades valorativas"),
            new(nameof(Asignatura.DescripcionAsignatura), "Descripción"),
            new(nameof(Asignatura.EstrategiaMetodologica), "Estrategia metodológica"),
            new(nameof(Asignatura.Evaluacion), "Evaluación"),
            new(nameof(Asignatura.EstadoAsignatura), SeccionEstado, "Estado")
        ]
    };

    public static readonly IReadOnlyDictionary<Type, FilaAuditada> Filas = new Dictionary<Type, FilaAuditada>
    {
        [typeof(ObjetivoCarrera)] = DePlan("Objetivos", v => DescribirObjetivo(v)),
        [typeof(ItemJustificacion)] = DePlan("Justificación", NombreYDescripcion),
        [typeof(MaterialDidactico)] = DePlan("Materiales didácticos", v =>
            Unir(NombreYDescripcion(v), Etiquetar("Imagen", v(nameof(MaterialDidactico.Imagen))))),
        [typeof(OrientacionMetodologica)] = DePlan(Orientaciones, NombreYDescripcion),
        [typeof(EvaluacionAprendizaje)] = DePlan("Evaluación de los aprendizajes", NombreYDescripcion),
        [typeof(RequisitoPermanenciaGraduacion)] = DePlan(Permanencia, NombreYDescripcion),
        [typeof(PerfilIngreso)] = DePlan("Perfil de ingreso", NombreYDescripcion,
            (typeof(PerfilCurricular), nameof(PerfilIngreso.IdPerfilCurricular))),
        [typeof(PerfilEgreso)] = DePlan("Perfil profesional", NombreYDescripcion,
            (typeof(PerfilCurricular), nameof(PerfilEgreso.IdPerfilCurricular))),
        [typeof(ReferenciaBibliograficaPlan)] = new(
            typeof(PlanEstudio), nameof(ReferenciaBibliograficaPlan.IdPlan),
            v => $"Referencias de {NombreSeccionPlan(v(nameof(ReferenciaBibliograficaPlan.Seccion)) as string)}",
            (v, _) => Linea(Unir(
                $"«{v(nameof(ReferenciaBibliograficaPlan.FragmentoTextoAsociado))}»",
                Etiquetar("Cita", v(nameof(ReferenciaBibliograficaPlan.Referencia)))))),
        [typeof(TematicaLey)] = new(
            typeof(PlanEstudio), nameof(TematicaLey.IdPlan), _ => "Abordaje de temática de ley",
            async (v, nombres) => new LineaCambio(
                Unir(
                    Etiquetar("Temática", v(nameof(TematicaLey.Nombre))),
                    Etiquetar("Legislación", v(nameof(TematicaLey.Legislacion))),
                    Etiquetar("Otras estrategias", v(nameof(TematicaLey.OtrasEstrategias)))),
                v(nameof(TematicaLey.IdAsignatura)) is { } id
                    ? $"Asignatura: {await nombres.AsignaturaAsync(id)}"
                    : "Sin asignaturas vinculadas")),
        [typeof(PlanAbsorcion)] = new(
            typeof(PlanEstudio), nameof(PlanAbsorcion.IdPlan), _ => Absorcion,
            async (v, nombres) => new LineaCambio(null,
                $"{await nombres.AsignaturaAsync(v(nameof(PlanAbsorcion.IdAsignatura)))} absorbe a "
                + await nombres.AsignaturaAsync(v(nameof(PlanAbsorcion.IdAsignaturaEquivalente))))),
        [typeof(MatrizCambio)] = DePlan("Matriz de cambios", v => Unir(
            Etiquetar("Cambio", v(nameof(MatrizCambio.Cambio))),
            Etiquetar("Plan vigente", v(nameof(MatrizCambio.PlanVigente))),
            Etiquetar("Plan actualizado", v(nameof(MatrizCambio.PlanActualizado))),
            Etiquetar("Justificación", v(nameof(MatrizCambio.Justificacion))))),
        [typeof(MatrizCongruencia)] = new(
            typeof(PlanEstudio), nameof(MatrizCongruencia.IdPlan), _ => Matriz,
            async (v, nombres) => new LineaCambio(null, Unir(
                $"Objetivo: {await nombres.ObjetivoAsync(v(nameof(MatrizCongruencia.IdObjetivoCarrera)))}",
                Etiquetar("Competencia", v(nameof(MatrizCongruencia.CompetenciaDiagnostico)))))),
        [typeof(MatrizCongruenciaAsignatura)] = new(
            typeof(PlanEstudio), nameof(MatrizCongruencia.IdPlan), _ => Matriz,
            async (v, nombres) => new LineaCambio(null,
                $"  Asignatura: {await nombres.AsignaturaAsync(v(nameof(MatrizCongruenciaAsignatura.IdAsignatura)))}"),
            (typeof(MatrizCongruencia), nameof(MatrizCongruenciaAsignatura.IdMatrizCongruencia))),
        [typeof(ActividadesArea)] = DePlan(Actividades, v => Etiquetar("Área", v(nameof(ActividadesArea.NombreArea)))),
        [typeof(Actividad)] = DePlan(Actividades, v => string.Join(" · ", new[]
            {
                $"  {v(nameof(Actividad.NumeroActividad))}. {v(nameof(Actividad.NombreActividad))}",
                $"{v(nameof(Actividad.FechaInicio)):MM/yyyy} a {v(nameof(Actividad.FechaFin)):MM/yyyy}",
                Etiquetar("Responsable", v(nameof(Actividad.ResponsableImplementacion))),
                Etiquetar("Observaciones", v(nameof(Actividad.Observacion)))
            }.Where(texto => texto.Length > 0)),
            (typeof(ActividadesArea), nameof(Actividad.IdArea))),

        [typeof(ObjetivoAsignatura)] = DeAsignatura("Objetivos", v => DescribirObjetivo(v)),
        [typeof(UnidadDidactica)] = DeAsignatura(Unidades, v => Unir(
            Etiquetar("Unidad", v(nameof(UnidadDidactica.Nombre))),
            Etiquetar("Objetivo", v(nameof(UnidadDidactica.Objetivo))))),
        [typeof(Contenido)] = DeAsignatura(Unidades, v => $"  Contenido: {NombreYDescripcion(v)}",
            (typeof(UnidadDidactica), nameof(Contenido.IdUnidadDidactica))),
        [typeof(ReferenciaBibliograficaAsignatura)] = DeAsignatura("Referencias bibliográficas",
            v => Formatear(v(nameof(ReferenciaBibliograficaAsignatura.Referencia))) ?? ""),
        [typeof(FuenteElectronicaAsignatura)] = DeAsignatura("Fuentes electrónicas",
            v => Formatear(v(nameof(FuenteElectronicaAsignatura.Referencia))) ?? ""),
        [typeof(PrerrequisitoAsignatura)] = new(
            typeof(Asignatura), nameof(PrerrequisitoAsignatura.IdAsignatura), _ => Prerrequisitos,
            async (v, nombres) => new LineaCambio(null,
                await nombres.AsignaturaAsync(v(nameof(PrerrequisitoAsignatura.IdPrerrequisitoAsignatura))))),
        [typeof(PrerrequisitoNoAsignatura)] = DeAsignatura(Prerrequisitos,
            v => Formatear(v(nameof(PrerrequisitoNoAsignatura.Nombre))) ?? "", rango: 2),

        [typeof(AsignaturaCarrera)] = new(
            typeof(Carrera), nameof(AsignaturaCarrera.IdCarrera), _ => "Asignaturas vinculadas",
            async (v, nombres) => new LineaCambio(null,
                await nombres.AsignaturaAsync(v(nameof(AsignaturaCarrera.IdAsignatura)))))
    };

    /// <summary>Entidades con un título propio, que arma <see cref="RegistradorCambios"/>.</summary>
    public static readonly IReadOnlySet<Type> Especiales = new HashSet<Type>
    {
        typeof(PlanAsignatura), typeof(UsuarioParticipantePlan),
        typeof(UsuarioParticipanteAsignatura), typeof(TokenAutenticacion)
    };

    /// <summary>Entidades que no guardan contenido editado por una persona.</summary>
    public static readonly IReadOnlySet<Type> Ignoradas = new HashSet<Type>
    {
        typeof(Rol), typeof(PerfilCurricular), typeof(RegistroCambio)
    };

    public static readonly IReadOnlySet<(Type, string)> PropiedadesIgnoradas = new HashSet<(Type, string)>
    {
        (typeof(Usuario), nameof(Usuario.FechaRegistro)),
        (typeof(Usuario), nameof(Usuario.UltimoAcceso))
    };

    public static string NombreSeccionPlan(string? vista) =>
        vista is not null && SeccionesPlan.TryGetValue(vista, out var nombre) ? nombre : vista ?? "sección";

    public static bool EsEstadoInactivo(object? estado) =>
        estado is EstadoRegistro.Inactivo or EstadoCuenta.Inactivo
            or EstadoAsignatura.Inactivo or EstadoPlanEstudio.Desactivado;

    /// <summary>Tipo de cambio predeterminado según lo que había antes y lo que queda.</summary>
    public static string Clasificar(bool habiaContenido, bool quedaContenido) =>
        !habiaContenido ? TiposCambio.Insercion
        : !quedaContenido ? TiposCambio.Eliminacion
        : TiposCambio.Edicion;

    public static string ClasificarEstado(object? anterior, object? nuevo) =>
        EsEstadoInactivo(nuevo) ? TiposCambio.Desactivacion
        : EsEstadoInactivo(anterior) ? TiposCambio.Reactivacion
        : TiposCambio.Edicion;

    /// <summary>Texto legible de un valor; null cuando está vacío.</summary>
    public static string? Formatear(object? valor) => valor switch
    {
        null => null,
        string texto when string.IsNullOrWhiteSpace(texto) => null,
        string texto when texto.StartsWith("data:", StringComparison.OrdinalIgnoreCase) => DescribirArchivo(texto),
        string texto => texto,
        decimal numero => numero.ToString("0.##", CultureInfo.InvariantCulture),
        DateTime fecha => fecha.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture),
        ModalidadPlanEstudio.NoPresencial or ModalidadAsignatura.Nopresencial => "No presencial",
        EstadoPlanEstudio.EnRevision => "En revisión",
        EstadoPlanEstudio.SalienteHistorico => "Saliente histórico",
        IFormattable otro => otro.ToString(null, CultureInfo.InvariantCulture),
        _ => valor.ToString()
    };

    // Una imagen incrustada pesa megabytes: se registra que cambió, no su contenido.
    private static string DescribirArchivo(string datos)
    {
        var huella = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(datos)))[..8];
        return $"Imagen adjunta ({Math.Max(1, datos.Length * 3L / 4 / 1024)} KB, identificador {huella})";
    }

    private static string DescribirObjetivo(Func<string, object?> valor) => Etiquetar(
        valor("TipoObjetivo") is TipoObjetivo.General ? "Objetivo general" : "Objetivo específico",
        valor("DescripcionObjetivo"));

    private static string NombreYDescripcion(Func<string, object?> valor) => string.Join(": ",
        new[] { Formatear(valor("Nombre")), Formatear(valor("Descripcion")) }.Where(texto => texto is not null));

    private static string Etiquetar(string etiqueta, object? valor) =>
        Formatear(valor) is { } texto ? $"{etiqueta}: {texto}" : "";

    private static string Unir(params string[] textos) =>
        string.Join("\n", textos.Where(texto => texto.Length > 0));

    private static Task<LineaCambio> Linea(string texto) => Task.FromResult(new LineaCambio(null, texto));

    private static FilaAuditada DePlan(
        string seccion,
        Func<Func<string, object?>, string> describir,
        (Type, string)? superior = null) =>
        new(typeof(PlanEstudio), "IdPlan", _ => seccion, (v, _) => Linea(describir(v)), superior);

    private static FilaAuditada DeAsignatura(
        string seccion,
        Func<Func<string, object?>, string> describir,
        (Type, string)? superior = null,
        int rango = 1) =>
        new(typeof(Asignatura), "IdAsignatura", _ => seccion, (v, _) => Linea(describir(v)), superior, rango);
}
