using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using GestionCurricular.Domain.Entities;

namespace GestionCurricular.Api.Controllers;

public sealed partial class PlanesEstudioController
{
    /// <summary>Datos que el reporte impreso necesita además del detalle del plan.</summary>
    [HttpGet("{id:int}/reporte")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ObtenerDatosReporte(int id, CancellationToken cancellationToken)
    {
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();

        var plan = await db.PlanesEstudio.AsNoTracking()
            .Include(entity => entity.Carrera)
            .FirstOrDefaultAsync(entity => entity.IdPlan == id, cancellationToken);
        if (plan is null || !await PuedeAccederAsync(actor, plan, cancellationToken)) return NotFound();

        var relaciones = await db.PlanesAsignaturas.AsNoTracking()
            .AsSplitQuery()
            .Where(relacion => relacion.IdPlan == id)
            .Include(relacion => relacion.Asignatura).ThenInclude(item => item.UnidadesDidacticas)
                .ThenInclude(unidad => unidad.Contenidos)
            .Include(relacion => relacion.Asignatura).ThenInclude(item => item.Objetivos)
            .Include(relacion => relacion.Asignatura).ThenInclude(item => item.ReferenciasBibliograficas)
            .Include(relacion => relacion.Asignatura).ThenInclude(item => item.FuentesElectronicas)
            .Include(relacion => relacion.Asignatura).ThenInclude(item => item.PrerrequisitosNoAsignatura)
            .Include(relacion => relacion.Asignatura).ThenInclude(item => item.ComoAsignatura)
                .ThenInclude(item => item.Prerrequisito)
            .OrderBy(relacion => relacion.NumeroCiclo)
            .ThenBy(relacion => relacion.NumeroOrden)
            .ThenBy(relacion => relacion.IdAsignatura)
            .ToListAsync(cancellationToken);
        var idsAsignaturas = relaciones.Select(relacion => relacion.IdAsignatura).ToArray();

        return Ok(new
        {
            especialistas = await ObtenerEspecialistasAsync(id, idsAsignaturas, cancellationToken),
            asignaturas = relaciones.Select(relacion => new
            {
                relacion.IdAsignatura,
                relacion.NumeroCiclo,
                relacion.Asignatura.CodigoAsignatura,
                relacion.Asignatura.NombreAsignatura,
                relacion.Asignatura.AreaFormacion,
                modalidad = relacion.Asignatura.Modalidad.ToString().ToLowerInvariant(),
                relacion.Asignatura.HorasCiclo,
                relacion.Asignatura.HorasSemana,
                relacion.Asignatura.HorasPracticas,
                relacion.Asignatura.DuracionCicloSemana,
                relacion.Asignatura.DuracionHoraClase,
                relacion.Asignatura.UnidadesValorativas,
                relacion.Asignatura.DescripcionAsignatura,
                relacion.Asignatura.EstrategiaMetodologica,
                relacion.Asignatura.Evaluacion,
                prerrequisitos = NombresPrerrequisitos(relacion.Asignatura),
                objetivos = relacion.Asignatura.Objetivos
                    .OrderBy(item => item.IdObjetivoAsignatura)
                    .Select(item => new
                    {
                        tipo = item.TipoObjetivo == TipoObjetivo.General ? "general" : "especifico",
                        item.DescripcionObjetivo
                    }),
                unidades = relacion.Asignatura.UnidadesDidacticas
                    .OrderBy(unidad => unidad.IdUnidadDidactica)
                    .Select(unidad => new
                    {
                        unidad.Nombre,
                        unidad.Objetivo,
                        contenidos = unidad.Contenidos
                            .OrderBy(contenido => contenido.IdContenido)
                            .Select(contenido => new { contenido.Nombre, contenido.Descripcion })
                    }),
                referencias = relacion.Asignatura.ReferenciasBibliograficas
                    .OrderBy(item => item.IdReferenciaBibliograficaAsignatura)
                    .Select(item => item.Referencia),
                fuentesElectronicas = relacion.Asignatura.FuentesElectronicas
                    .OrderBy(item => item.IdFuenteElectronicaAsignatura)
                    .Select(item => item.Referencia)
            }),
            absorbidas = await ObtenerAbsorbidasAsync(plan, relaciones, cancellationToken)
        });
    }

    private static List<string> NombresPrerrequisitos(Asignatura asignatura) =>
        asignatura.ComoAsignatura.Select(item => item.Prerrequisito.NombreAsignatura)
            .Concat(asignatura.PrerrequisitosNoAsignatura.Select(item => item.Nombre))
            .ToList();

    // Quienes trabajan en el plan y quienes desarrollan sus asignaturas, sin repetir personas.
    private async Task<object> ObtenerEspecialistasAsync(
        int idPlan,
        int[] idsAsignaturas,
        CancellationToken cancellationToken)
    {
        var delPlan = await db.UsuariosParticipantesPlan.AsNoTracking()
            .Where(relacion => relacion.IdPlan == idPlan)
            .Select(relacion => new
            {
                relacion.IdUsuario,
                relacion.Usuario.NombreCompleto,
                relacion.Usuario.GradoAcademico,
                relacion.Usuario.ExperienciaEducacionSuperior
            })
            .ToListAsync(cancellationToken);
        var deAsignaturas = await db.UsuariosParticipantesAsignatura.AsNoTracking()
            .Where(relacion => idsAsignaturas.Contains(relacion.IdAsignatura))
            .Select(relacion => new
            {
                relacion.IdUsuario,
                relacion.Usuario.NombreCompleto,
                relacion.Usuario.GradoAcademico,
                relacion.Usuario.ExperienciaEducacionSuperior,
                relacion.Asignatura.NombreAsignatura
            })
            .ToListAsync(cancellationToken);

        return delPlan
            .Concat(deAsignaturas.Select(item => new
            {
                item.IdUsuario,
                item.NombreCompleto,
                item.GradoAcademico,
                item.ExperienciaEducacionSuperior
            }))
            .DistinctBy(item => item.IdUsuario)
            .Select(item => new
            {
                item.NombreCompleto,
                item.GradoAcademico,
                item.ExperienciaEducacionSuperior,
                participaEnPlan = delPlan.Any(otro => otro.IdUsuario == item.IdUsuario),
                asignaturas = deAsignaturas.Where(otro => otro.IdUsuario == item.IdUsuario)
                    .Select(otro => otro.NombreAsignatura).ToList()
            })
            .ToList();
    }

    // Asignatura del plan anterior que corresponde a cada una de este plan, con su ubicación.
    // Las que no absorben a otra siguen siendo la misma.
    private async Task<object> ObtenerAbsorbidasAsync(
        PlanEstudio plan,
        IReadOnlyCollection<PlanAsignatura> relaciones,
        CancellationToken cancellationToken)
    {
        var idPlan = plan.IdPlan;
        var pares = await db.PlanesAbsorcion.AsNoTracking()
            .AsSplitQuery()
            .Where(item => item.IdPlan == idPlan)
            .OrderBy(item => item.IdPlanAbsorcion)
            .Include(item => item.AsignaturaEquivalente).ThenInclude(item => item.PrerrequisitosNoAsignatura)
            .Include(item => item.AsignaturaEquivalente).ThenInclude(item => item.ComoAsignatura)
                .ThenInclude(item => item.Prerrequisito)
            .ToListAsync(cancellationToken);
        var idsAbsorbidas = pares.Select(item => item.IdAsignaturaEquivalente).Distinct().ToArray();
        var idsQueAbsorben = pares.Select(item => item.IdAsignatura).ToArray();
        var iguales = relaciones.Select(relacion => relacion.Asignatura)
            .Where(item => !idsQueAbsorben.Contains(item.IdAsignatura) && !idsAbsorbidas.Contains(item.IdAsignatura))
            .ToArray();
        var ids = idsAbsorbidas.Concat(iguales.Select(item => item.IdAsignatura)).ToArray();
        var origenes = await db.PlanesAsignaturas.AsNoTracking()
            .Where(relacion => relacion.IdPlan != idPlan && ids.Contains(relacion.IdAsignatura))
            .Select(relacion => new
            {
                relacion.IdPlan,
                relacion.IdAsignatura,
                relacion.NumeroCiclo,
                relacion.NumeroOrden,
                relacion.PlanEstudio.CicloInicio,
                relacion.PlanEstudio.CicloFin,
                // Correlativo dentro del plan: el orden se guarda por ciclo.
                correlativo = 1 + db.PlanesAsignaturas.Count(otra => otra.IdPlan == relacion.IdPlan
                    && (otra.NumeroCiclo < relacion.NumeroCiclo
                        || (otra.NumeroCiclo == relacion.NumeroCiclo
                            && (otra.NumeroOrden < relacion.NumeroOrden
                                || (otra.NumeroOrden == relacion.NumeroOrden
                                    && otra.IdAsignatura < relacion.IdAsignatura)))))
            })
            .ToListAsync(cancellationToken);
        // Si las asignaturas están en varios planes, se usa el que contiene más de ellas.
        var cantidades = origenes.Where(item => idsAbsorbidas.Contains(item.IdAsignatura))
            .CountBy(item => item.IdPlan)
            .ToDictionary();
        // El plan anterior es el que contiene más absorbidas; si no hay, el previo de la misma carrera.
        int? idPlanAnterior = cantidades.Count > 0
            ? cantidades.OrderByDescending(item => item.Value).ThenBy(item => item.Key).First().Key
            : (await db.PlanesEstudio.AsNoTracking()
                .Where(item => item.IdCarrera == plan.IdCarrera && item.IdPlan != idPlan)
                .Select(item => new { item.IdPlan, item.CicloInicio })
                .ToListAsync(cancellationToken))
                .Where(item => string.CompareOrdinal(OrdenCiclo(item.CicloInicio), OrdenCiclo(plan.CicloInicio)) < 0)
                .OrderByDescending(item => OrdenCiclo(item.CicloInicio), StringComparer.Ordinal)
                .ThenByDescending(item => item.IdPlan)
                .FirstOrDefault()?.IdPlan;

        return pares
            .Select(par => (IdAbsorbe: par.IdAsignatura, Anterior: par.AsignaturaEquivalente, EsLaMisma: false))
            .Concat(iguales.Select(item => (IdAbsorbe: item.IdAsignatura, Anterior: item, EsLaMisma: true)))
            .Select(fila =>
            {
                var origen = origenes
                    .Where(item => item.IdAsignatura == fila.Anterior.IdAsignatura
                        && (!fila.EsLaMisma || item.IdPlan == idPlanAnterior))
                    .OrderByDescending(item => cantidades.GetValueOrDefault(item.IdPlan))
                    .ThenBy(item => item.IdPlan)
                    .FirstOrDefault();
                return new
                {
                    idAsignaturaAbsorbe = fila.IdAbsorbe,
                    fila.EsLaMisma,
                    fila.Anterior.CodigoAsignatura,
                    fila.Anterior.NombreAsignatura,
                    fila.Anterior.UnidadesValorativas,
                    prerrequisitos = NombresPrerrequisitos(fila.Anterior),
                    numeroCiclo = origen?.NumeroCiclo,
                    origen?.correlativo,
                    origen?.CicloInicio,
                    origen?.CicloFin
                };
            }).ToList();
    }

    // "2-2027" → "2027-2", para comparar ciclos por fecha.
    private static string OrdenCiclo(string ciclo) => string.Join('-', ciclo.Trim().Split('-').Reverse());
}
