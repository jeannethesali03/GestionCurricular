using System.Security.Claims;
using GestionCurricular.Api.Contracts;
using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/planes-estudio/{idPlan:int}/asignaturas")]
public sealed class PlanAsignaturasController(GestionCurricularDbContext db) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(AsignaturasDePlanResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AsignaturasDePlanResponse>> ObtenerAsignaturas(
        int idPlan,
        CancellationToken cancellationToken)
    {
        var (actor, plan) = await ObtenerContextoAsync(idPlan, cancellationToken);
        if (actor is null) return Unauthorized();
        if (plan is null) return NotFound();
        if (!await PuedeAccederAsync(actor, plan, cancellationToken)) return Forbid();

        var relaciones = await db.PlanesAsignaturas.AsNoTracking()
            .Include(relacion => relacion.Asignatura).ThenInclude(asignatura => asignatura.Objetivos)
            .Include(relacion => relacion.Asignatura).ThenInclude(asignatura => asignatura.ComoAsignatura)
            .Include(relacion => relacion.Asignatura).ThenInclude(asignatura => asignatura.UnidadesDidacticas)
            .Include(relacion => relacion.Asignatura).ThenInclude(asignatura => asignatura.ReferenciasBibliograficas)
            .Include(relacion => relacion.Asignatura).ThenInclude(asignatura => asignatura.FuentesElectronicas)
            .Where(relacion => relacion.IdPlan == idPlan)
            .OrderBy(relacion => relacion.NumeroCiclo)
            .ThenBy(relacion => relacion.NumeroOrden)
            .ToListAsync(cancellationToken);
        var asignaturas = relaciones.Select(relacion => new PlanAsignaturaResponse(
                relacion.IdAsignatura,
                relacion.Asignatura.CodigoAsignatura,
                relacion.Asignatura.NombreAsignatura,
                relacion.Asignatura.AreaFormacion,
                relacion.Asignatura.UnidadesValorativas,
                relacion.NumeroCiclo,
                relacion.NumeroOrden,
                SeccionesCompletas(relacion.Asignatura),
                7,
                relacion.Asignatura.ComoAsignatura
                    .Select(prerequisito => prerequisito.IdPrerrequisitoAsignatura)
                    .Distinct()
                    .ToArray()))
            .ToArray();
        var relacionesOpciones = await db.AsignaturasCarrera.AsNoTracking()
            .Include(relacion => relacion.Asignatura)
                .ThenInclude(asignatura => asignatura.ComoAsignatura)
            .Include(relacion => relacion.Asignatura)
                .ThenInclude(asignatura => asignatura.PrerrequisitosNoAsignatura)
            .Where(relacion => relacion.Carrera.IdFacultad == plan.Carrera.IdFacultad
                && relacion.Asignatura.EstadoAsignatura == EstadoAsignatura.Activo
                && !db.PlanesAsignaturas.Any(planAsignatura =>
                    planAsignatura.IdPlan == idPlan
                    && planAsignatura.IdAsignatura == relacion.IdAsignatura))
            .OrderBy(relacion => relacion.Asignatura.CodigoAsignatura)
            .ToListAsync(cancellationToken);
        var opciones = relacionesOpciones
            .GroupBy(relacion => relacion.IdAsignatura)
            .Select(grupo =>
            {
                var relacion = grupo.First();
                var asignatura = relacion.Asignatura;
                return new AsignaturaPlanOpcionResponse(
                    asignatura.IdAsignatura,
                    asignatura.CodigoAsignatura,
                    asignatura.NombreAsignatura,
                    asignatura.AreaFormacion,
                    asignatura.UnidadesValorativas,
                    asignatura.ComoAsignatura
                        .Select(prerequisito => prerequisito.IdPrerrequisitoAsignatura)
                        .Distinct()
                        .ToArray(),
                    asignatura.PrerrequisitosNoAsignatura
                        .Select(prerequisito => prerequisito.Nombre)
                        .Distinct()
                        .ToArray());
            })
            .ToArray();

        return Ok(new AsignaturasDePlanResponse(
            plan.IdPlan,
            plan.IdCarrera,
            plan.Carrera.NombreCarrera,
            plan.CicloInicio,
            plan.CicloFin,
            opciones,
            asignaturas));
    }

    [HttpPut("{idAsignatura:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> VincularAsignatura(
        int idPlan,
        int idAsignatura,
        ActualizarPlanAsignaturaRequest request,
        CancellationToken cancellationToken)
    {
        var (actor, plan) = await ObtenerContextoAsync(idPlan, cancellationToken);
        if (actor is null) return Unauthorized();
        if (plan is null) return NotFound();
        if (!await PuedeAccederAsync(actor, plan, cancellationToken)) return Forbid();
        if (plan.EstadoPlan == EstadoPlanEstudio.Desactivado)
        {
            return Conflict(new ProblemDetails
            {
                Title = "No se puede modificar un plan desactivado.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var asignaturaValida = await db.AsignaturasCarrera.AnyAsync(relacion =>
            relacion.IdAsignatura == idAsignatura
            && relacion.Carrera.IdFacultad == plan.Carrera.IdFacultad
            && relacion.Asignatura.EstadoAsignatura == EstadoAsignatura.Activo,
            cancellationToken);
        if (!asignaturaValida)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "La asignatura no está activa o no pertenece a la carrera de este plan.",
                Status = StatusCodes.Status400BadRequest
            });
        }
        if (request.NumeroCiclo < 1)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "El ciclo debe ser mayor o igual a 1.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var cantidadCiclos = CalcularCantidadCiclos(plan.CicloInicio, plan.CicloFin);
        if (request.NumeroCiclo > cantidadCiclos)
        {
            return BadRequest(new ProblemDetails
            {
                Title = $"El plan contiene únicamente {cantidadCiclos} ciclos.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var relacionExistente = await db.PlanesAsignaturas
            .AsNoTracking()
            .FirstOrDefaultAsync(item =>
                item.IdPlan == idPlan && item.IdAsignatura == idAsignatura,
                cancellationToken);
        if (relacionExistente is not null
            && relacionExistente.NumeroCiclo == request.NumeroCiclo
            && relacionExistente.NumeroOrden == request.NumeroOrden)
        {
            return NoContent();
        }

        var prerrequisitosAsignatura = await db.PrerrequisitosAsignatura
            .AsNoTracking()
            .Where(item => item.IdAsignatura == idAsignatura)
            .Select(item => item.IdPrerrequisitoAsignatura)
            .ToArrayAsync(cancellationToken);

        var asignaturasCiclosAnteriores = await db.PlanesAsignaturas.AsNoTracking()
            .Where(item => item.IdPlan == idPlan
                && item.NumeroCiclo < request.NumeroCiclo)
            .Select(item => item.IdAsignatura)
            .ToArrayAsync(cancellationToken);

        var asignaturasMismoCiclo = await db.PlanesAsignaturas.AsNoTracking()
            .Where(item => item.IdPlan == idPlan
                && item.NumeroCiclo == request.NumeroCiclo
                && item.IdAsignatura != idAsignatura)
            .Select(item => item.IdAsignatura)
            .ToArrayAsync(cancellationToken);

        if (asignaturasMismoCiclo.Length > 0)
        {
            var idsComoPrerrequisitos = await db.PrerrequisitosAsignatura.AsNoTracking()
                .Where(item =>
                    asignaturasMismoCiclo.Contains(item.IdAsignatura)
                    && item.IdPrerrequisitoAsignatura == idAsignatura)
                .Select(item => item.IdAsignatura)
                .ToArrayAsync(cancellationToken);
            var tieneDependenciaDirecta = prerrequisitosAsignatura
                .Any(prerequisito => asignaturasMismoCiclo.Contains(prerequisito));
            if (tieneDependenciaDirecta || idsComoPrerrequisitos.Length > 0)
            {
                return BadRequest(new ProblemDetails
                {
                    Title = "Dos asignaturas del mismo ciclo no pueden ser prerrequisito una de otra.",
                    Status = StatusCodes.Status400BadRequest
                });
            }
        }

        if (prerrequisitosAsignatura.Length > 0
            && prerrequisitosAsignatura.Any(prerequisito =>
                !asignaturasCiclosAnteriores.Contains(prerequisito)))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Los prerrequisitos de esta asignatura deben cursarse en un ciclo anterior.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        var relacion = await db.PlanesAsignaturas.FirstOrDefaultAsync(item =>
            item.IdPlan == idPlan && item.IdAsignatura == idAsignatura,
            cancellationToken);
        var cicloAnterior = relacion?.NumeroCiclo;
        if (relacion is null)
        {
            var ultimoOrden = await db.PlanesAsignaturas
                .Where(item => item.IdPlan == idPlan && item.NumeroCiclo == request.NumeroCiclo)
                .Select(item => (int?)item.NumeroOrden)
                .MaxAsync(cancellationToken);
            db.PlanesAsignaturas.Add(new PlanAsignatura
            {
                IdPlan = idPlan,
                IdAsignatura = idAsignatura,
                NumeroCiclo = request.NumeroCiclo,
                NumeroOrden = (ultimoOrden ?? 0) + 1
            });
        }
        else
        {
            relacion.NumeroCiclo = request.NumeroCiclo;
        }

        await db.SaveChangesAsync(cancellationToken);
        foreach (var ciclo in new[] { cicloAnterior, (int?)request.NumeroCiclo }.Distinct())
        {
            if (ciclo is null) continue;
            var relacionesCiclo = await db.PlanesAsignaturas
                .Where(item => item.IdPlan == idPlan && item.NumeroCiclo == ciclo)
                .OrderBy(item => item.NumeroOrden)
                .ToListAsync(cancellationToken);
            if (relacion is not null && ciclo == request.NumeroCiclo)
            {
                var deseado = Math.Clamp(request.NumeroOrden, 1, relacionesCiclo.Count);
                relacionesCiclo.Remove(relacion);
                relacionesCiclo.Insert(deseado - 1, relacion);
            }
            for (var i = 0; i < relacionesCiclo.Count; i++)
                relacionesCiclo[i].NumeroOrden = i + 1;
        }
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpDelete("{idAsignatura:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DesvincularAsignatura(
        int idPlan,
        int idAsignatura,
        CancellationToken cancellationToken)
    {
        var (actor, plan) = await ObtenerContextoAsync(idPlan, cancellationToken);
        if (actor is null) return Unauthorized();
        if (plan is null) return NotFound();
        if (!await PuedeAccederAsync(actor, plan, cancellationToken)) return Forbid();
        if (plan.EstadoPlan == EstadoPlanEstudio.Desactivado)
        {
            return Conflict(new ProblemDetails
            {
                Title = "No se puede modificar un plan desactivado.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var relacion = await db.PlanesAsignaturas.FirstOrDefaultAsync(item =>
            item.IdPlan == idPlan && item.IdAsignatura == idAsignatura,
            cancellationToken);
        if (relacion is not null)
        {
            var ciclo = relacion.NumeroCiclo;
            db.PlanesAsignaturas.Remove(relacion);
            await db.SaveChangesAsync(cancellationToken);
            var restantes = await db.PlanesAsignaturas
                .Where(item => item.IdPlan == idPlan && item.NumeroCiclo == ciclo)
                .OrderBy(item => item.NumeroOrden)
                .ToListAsync(cancellationToken);
            for (var i = 0; i < restantes.Count; i++)
                restantes[i].NumeroOrden = i + 1;
            await db.SaveChangesAsync(cancellationToken);
        }

        return NoContent();
    }

    private static int CalcularCantidadCiclos(string cicloInicio, string cicloFin)
    {
        static bool IntentarParsear(string valor, out int ciclo, out int anio)
        {
            ciclo = 0;
            anio = 0;
            var partes = valor.Split('-', StringSplitOptions.RemoveEmptyEntries);
            return partes.Length >= 2
                && int.TryParse(partes[0], out ciclo)
                && int.TryParse(partes[1], out anio);
        }

        if (IntentarParsear(cicloInicio, out var inicioCiclo, out var inicioAnio)
            && IntentarParsear(cicloFin, out var finCiclo, out var finAnio)
            && finAnio >= inicioAnio)
        {
            var total = (finAnio - inicioAnio) * 2
                + finCiclo
                - inicioCiclo
                + 1;
            if (total > 0) return total;
        }
        return 1;
    }

    private async Task<(Usuario? Actor, PlanEstudio? Plan)> ObtenerContextoAsync(
        int idPlan,
        CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var idUsuario))
        {
            return (null, null);
        }

        var actor = await db.Usuarios.AsNoTracking()
            .Include(usuario => usuario.Rol)
            .FirstOrDefaultAsync(usuario =>
                usuario.IdUsuario == idUsuario
                && usuario.EstadoCuenta == EstadoCuenta.Activo,
                cancellationToken);
        var plan = await db.PlanesEstudio.AsNoTracking()
            .Include(item => item.Carrera)
            .FirstOrDefaultAsync(item => item.IdPlan == idPlan, cancellationToken);
        return (actor, plan);
    }

    private async Task<bool> PuedeAccederAsync(
        Usuario actor,
        PlanEstudio plan,
        CancellationToken cancellationToken)
    {
        if (string.Equals(actor.Rol.NombreRol, "SUPER_USUARIO", StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        if (string.Equals(actor.Rol.NombreRol, "ADMINISTRADOR", StringComparison.OrdinalIgnoreCase))
        {
            return actor.IdFacultad == plan.Carrera.IdFacultad;
        }

        return (string.Equals(actor.Rol.NombreRol, "USUARIO", StringComparison.OrdinalIgnoreCase)
                || string.Equals(actor.Rol.NombreRol, "USUARIO_ESTANDAR", StringComparison.OrdinalIgnoreCase))
            && await db.UsuariosParticipantesPlan.AnyAsync(relacion =>
                relacion.IdPlan == plan.IdPlan
                && relacion.IdUsuario == actor.IdUsuario,
                cancellationToken);
    }

    private static int SeccionesCompletas(Asignatura asignatura) =>
        1
        + (string.IsNullOrWhiteSpace(asignatura.DescripcionAsignatura) ? 0 : 1)
        + (asignatura.Objetivos.Any(item => item.TipoObjetivo == TipoObjetivo.General)
            && asignatura.Objetivos.Any(item => item.TipoObjetivo == TipoObjetivo.Especifico) ? 1 : 0)
        + (asignatura.UnidadesDidacticas.Count > 0 ? 1 : 0)
        + (string.IsNullOrWhiteSpace(asignatura.EstrategiaMetodologica) ? 0 : 1)
        + (string.IsNullOrWhiteSpace(asignatura.Evaluacion) ? 0 : 1)
        + (asignatura.ReferenciasBibliograficas.Count > 0
            && asignatura.FuentesElectronicas.Count > 0 ? 1 : 0);
}
