using GestionCurricular.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Api.Services;

/// <summary>Avance de un plan: rutas de las secciones con contenido y asignaturas vinculadas.</summary>
public sealed record AvancePlan(IReadOnlyList<string> SeccionesCompletas, int AsignaturasVinculadas);

/// <summary>Única definición de cuándo está completa cada una de las secciones de un plan.</summary>
public static class CompletitudPlanes
{
    public const int TotalSecciones = 17;

    public static async Task<Dictionary<int, AvancePlan>> ObtenerAvancesAsync(
        this GestionCurricularDbContext db,
        IReadOnlyCollection<int> idsPlanes,
        CancellationToken cancellationToken)
    {
        // Solo se traen indicadores: los textos e imágenes del plan pueden ser muy grandes.
        var planes = await db.PlanesEstudio.AsNoTracking()
            .Where(plan => idsPlanes.Contains(plan.IdPlan))
            .Select(plan => new
            {
                plan.IdPlan,
                Generalidades = !string.IsNullOrWhiteSpace(plan.TituloOtorgar)
                    && !string.IsNullOrWhiteSpace(plan.RequisitosIngreso),
                Fundamentacion = !string.IsNullOrWhiteSpace(plan.Fundamentacion),
                Justificacion = !string.IsNullOrWhiteSpace(plan.Justificacion),
                Objetivos = plan.ObjetivosCarrera.Any(),
                PerfilIngreso = plan.PerfilesCurriculares.Any(perfil => perfil.PerfilesIngreso.Any()),
                PerfilProfesional = plan.PerfilesCurriculares.Any(perfil => perfil.PerfilesEgreso.Any()),
                Estructura = (plan.ImagenPensum != null && plan.ImagenPensum != "")
                    || !string.IsNullOrWhiteSpace(plan.AsignaturasCicloExtraordinario),
                Asignaturas = plan.Asignaturas.Count(),
                Materiales = plan.MaterialesDidacticos.Any(),
                Practicas = !string.IsNullOrWhiteSpace(plan.ServicioSocialPracticasProfesionales),
                Orientaciones = !string.IsNullOrWhiteSpace(plan.OrientacionMetodologicaTexto)
                    || plan.OrientacionesMetodologicas.Any(),
                Evaluacion = plan.EvaluacionesAprendizaje.Any(),
                Permanencia = !string.IsNullOrWhiteSpace(plan.RequisitosPermanenciaGraduacionTexto)
                    || plan.RequisitosPermanenciaGraduacion.Any(),
                TematicaLey = db.TematicasLey.Any(tema => tema.IdPlan == plan.IdPlan
                    && (tema.IdAsignatura == null
                        || plan.Asignaturas.Any(relacion => relacion.IdAsignatura == tema.IdAsignatura))),
                Absorcion = !string.IsNullOrWhiteSpace(plan.PoliticasAbsorcion),
                Actividades = plan.ActividadesAreas.Any(area => area.Actividades.Any()),
                Congruencia = plan.MatricesCongruencia.Any()
            })
            .ToListAsync(cancellationToken);

        return planes.ToDictionary(
            plan => plan.IdPlan,
            plan =>
            {
                (string Ruta, bool Completa)[] secciones =
                [
                    ("generalidades-carrera", plan.Generalidades),
                    ("fundamentacion", plan.Fundamentacion),
                    ("justificacion", plan.Justificacion),
                    ("objetivos-carrera", plan.Objetivos),
                    ("perfil-ingreso", plan.PerfilIngreso),
                    ("perfil-profesional", plan.PerfilProfesional),
                    ("estructura-curricular", plan.Estructura),
                    ("programas-asignatura", plan.Asignaturas > 0),
                    ("materiales", plan.Materiales),
                    ("practicas", plan.Practicas),
                    ("orientaciones", plan.Orientaciones),
                    ("evaluacion-aprendizajes", plan.Evaluacion),
                    ("permanencia", plan.Permanencia),
                    ("tematica-ley", plan.TematicaLey),
                    ("plan-absorcion", plan.Absorcion),
                    ("programacion-actividades", plan.Actividades),
                    ("matriz-congruencia", plan.Congruencia)
                ];
                return new AvancePlan(
                    secciones.Where(seccion => seccion.Completa).Select(seccion => seccion.Ruta).ToArray(),
                    plan.Asignaturas);
            });
    }
}
