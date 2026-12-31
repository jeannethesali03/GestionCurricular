using GestionCurricular.Api.Contracts;
using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authorization;
using GestionCurricular.Api.Seguridad;
using GestionCurricular.Api.Services;
using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Globalization;

namespace GestionCurricular.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/planes-estudio")]
public sealed partial class PlanesEstudioController(
    GestionCurricularDbContext db,
    PlanEdicionLockService locks) : ControllerBase
{
    [HttpGet("{id:int}/detalles")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> ObtenerDetalles(
        int id,
        [FromQuery] bool incluirInactivos = false,
        CancellationToken cancellationToken = default)
    {
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();

        var plan = await db.PlanesEstudio
            .AsNoTracking()
            .AsSplitQuery()
            .Include(entity => entity.Carrera)
                .ThenInclude(carrera => carrera.Facultad)
                .ThenInclude(facultad => facultad.Sede)
            .Include(entity => entity.UsuariosParticipantes).ThenInclude(relacion => relacion.Usuario)
            .Include(entity => entity.ActividadesAreas)
                .ThenInclude(area => area.Actividades)
            .Include(entity => entity.OrientacionesMetodologicas)
            .Include(entity => entity.RequisitosPermanenciaGraduacion)
            .Include(entity => entity.EvaluacionesAprendizaje)
            .Include(entity => entity.ItemsJustificacion)
            .Include(entity => entity.MaterialesDidacticos)
            .Include(entity => entity.ObjetivosCarrera).ThenInclude(objetivo => objetivo.MatricesCongruencia)
                .ThenInclude(matriz => matriz.Asignaturas).ThenInclude(relacion => relacion.Asignatura)
            .Include(entity => entity.PerfilesCurriculares).ThenInclude(perfil => perfil.PerfilesIngreso)
            .Include(entity => entity.PerfilesCurriculares).ThenInclude(perfil => perfil.PerfilesEgreso)
            .Include(entity => entity.ReferenciasBibliograficas)
            .Include(entity => entity.PlanesAbsorcion).ThenInclude(relacion => relacion.Asignatura)
            .Include(entity => entity.PlanesAbsorcion).ThenInclude(relacion => relacion.AsignaturaEquivalente)
            .Include(entity => entity.MatricesCambios).ThenInclude(matriz => matriz.Asignatura)
            .Include(entity => entity.MatricesCongruencia)
                .ThenInclude(matriz => matriz.Asignaturas).ThenInclude(relacion => relacion.Asignatura)
            .Include(entity => entity.Asignaturas).ThenInclude(relacion => relacion.Asignatura)
            .FirstOrDefaultAsync(entity => entity.IdPlan == id, cancellationToken);

        if (plan is null)
        {
            return NotFound();
        }
        if (!await PuedeAccederAsync(actor, plan, cancellationToken))
        {
            return NotFound();
        }

        var idsAsignaturasPlan = plan.Asignaturas.Select(item => item.IdAsignatura).ToArray();
        var asignaturasFacultad = await db.Asignaturas.AsNoTracking()
            .Where(asignatura => asignatura.EstadoAsignatura == EstadoAsignatura.Activo
                && (asignatura.IdFacultad == plan.Carrera.IdFacultad
                    || asignatura.Carreras.Any(relacion =>
                        relacion.Carrera.IdFacultad == plan.Carrera.IdFacultad)))
            .Select(asignatura => new
            {
                asignatura.IdAsignatura,
                asignatura.CodigoAsignatura,
                asignatura.NombreAsignatura
            })
            .ToListAsync(cancellationToken);
        var tematicasLey = await db.TematicasLey.AsNoTracking()
            .Where(item => item.IdPlan == id
                && (!item.IdAsignatura.HasValue || idsAsignaturasPlan.Contains(item.IdAsignatura.Value)))
            .Select(item => new
            {
                item.IdAsignatura,
                item.Nombre,
                item.Legislacion,
                item.OtrasEstrategias
            })
            .ToListAsync(cancellationToken);

        var avances = await db.ObtenerAvancesAsync([id], cancellationToken);

        return Ok(new
        {
            plan = ConAvance(ConvertirRespuesta(plan), avances),
            participantes = plan.UsuariosParticipantes
                .Select(relacion => new
                {
                    relacion.IdUsuarioParticipantePlan,
                    relacion.IdUsuario,
                    relacion.Usuario.Correo,
                    relacion.Usuario.NombreCompleto,
                    estado = "activo"
                }),
            actividades = plan.ActividadesAreas
                .SelectMany(area => area.Actividades)
                .Select(item => new
                {
                    item.IdActividad,
                    item.IdArea,
                    item.NumeroActividad,
                    nombreArea = item.ActividadesArea.NombreArea,
                    item.NombreActividad,
                    item.FechaInicio,
                    item.FechaFin,
                    item.ResponsableImplementacion,
                    item.Observacion,
                    estado = "activo"
                }),
            orientacionesMetodologicas = plan.OrientacionesMetodologicas
                .Select(item => new
                {
                    item.IdOrientacionMetodologica,
                    item.Nombre,
                    item.Descripcion,
                    estado = "activo"
                }),
            requisitosPermanenciaGraduacion = plan.RequisitosPermanenciaGraduacion
                .Select(item => new
                {
                    item.IdRequisitoPermanenciaGraduacion,
                    item.Nombre,
                    item.Descripcion,
                    estado = "activo"
                }),
            evaluacionesAprendizaje = plan.EvaluacionesAprendizaje
                .Select(item => new
                {
                    item.IdEvaluacionAprendizaje,
                    item.Nombre,
                    item.Descripcion,
                    estado = "activo"
                }),
            itemsJustificacion = plan.ItemsJustificacion
                .Select(item => new
                {
                    item.IdItemJustificacion,
                    item.Nombre,
                    item.Descripcion,
                    estado = "activo"
                }),
            materialesDidacticos = plan.MaterialesDidacticos
                .Select(item => new
                {
                    item.IdMaterialDidactico,
                    item.Nombre,
                    item.Descripcion,
                    item.Imagen,
                    estado = "activo"
                }),
            objetivosCarrera = plan.ObjetivosCarrera
                .Select(item => new
                {
                    item.IdObjetivoCarrera,
                    tipo = item.TipoObjetivo == TipoObjetivo.General ? "general" : "especifico",
                    item.DescripcionObjetivo,
                    estado = "activo",
                    matricesCongruencia = item.MatricesCongruencia
                        .Select(matriz => new
                        {
                            matriz.IdMatrizCongruencia,
                            matriz.CompetenciaDiagnostico,
                            estado = "activo",
                            asignaturas = matriz.Asignaturas
                                .Select(relacion => new
                                {
                                    relacion.IdAsignatura,
                                    relacion.Asignatura.CodigoAsignatura,
                                    relacion.Asignatura.NombreAsignatura,
                                    estado = "activo"
                                })
                        })
                }),
            perfilesCurriculares = plan.PerfilesCurriculares
                .Select(perfil => new
                {
                    perfil.IdPerfilCurricular,
                    estado = "activo",
                    perfilesIngreso = perfil.PerfilesIngreso
                        .Select(item => new
                        {
                            item.IdPerfilIngreso,
                            item.Nombre,
                            item.Descripcion,
                            estado = "activo"
                        }),
                    perfilesEgreso = perfil.PerfilesEgreso
                        .Select(item => new
                        {
                            item.IdPerfilEgreso,
                            item.Nombre,
                            item.Descripcion,
                            estado = "activo"
                        })
                }),
            referenciasBibliograficas = plan.ReferenciasBibliograficas
                .OrderBy(item => item.IdReferenciaBibliograficaPlan)
                .Select(item => new
                {
                    item.IdReferenciaBibliograficaPlan,
                    item.Seccion,
                    item.Referencia,
                    item.FragmentoTextoAsociado,
                    estado = "activo"
                }),
            planesAbsorcion = plan.PlanesAbsorcion
                .Select(item => new
                {
                    item.IdPlanAbsorcion,
                    asignatura = new { item.IdAsignatura, item.Asignatura.CodigoAsignatura, item.Asignatura.NombreAsignatura },
                    equivalente = new { item.IdAsignaturaEquivalente, item.AsignaturaEquivalente.CodigoAsignatura, item.AsignaturaEquivalente.NombreAsignatura },
                    estado = "activo"
                }),
            asignaturasFacultad,
            tematicasLey = tematicasLey
                .GroupBy(item => new { item.Nombre, item.Legislacion, item.OtrasEstrategias })
                .Select(grupo => new
                {
                    grupo.Key.Nombre,
                    grupo.Key.Legislacion,
                    estrategias = grupo.Key.OtrasEstrategias,
                    asignaturas = grupo.Where(item => item.IdAsignatura.HasValue)
                        .Select(item => item.IdAsignatura!.Value)
                        .Distinct()
                }),
            matricesCambios = plan.MatricesCambios
                .Select(item => new
                {
                    item.IdMatrizCambios,
                    item.IdAsignatura,
                    nombreAsignatura = item.Asignatura == null ? null : item.Asignatura.NombreAsignatura,
                    item.Cambio,
                    item.PlanVigente,
                    item.PlanActualizado,
                    item.Justificacion,
                    estado = "activo"
                }),
            matricesCongruencia = plan.MatricesCongruencia
                .Select(matriz => new
                {
                    matriz.IdMatrizCongruencia,
                    matriz.IdObjetivoCarrera,
                    matriz.CompetenciaDiagnostico,
                    estado = "activo",
                    asignaturas = matriz.Asignaturas
                        .Select(relacion => new
                        {
                            relacion.IdAsignatura,
                            relacion.Asignatura.NombreAsignatura,
                            estado = "activo"
                        })
                }),
            asignaturas = plan.Asignaturas
                .Select(relacion => new
                {
                    relacion.IdAsignatura,
                    relacion.Asignatura.CodigoAsignatura,
                    relacion.Asignatura.NombreAsignatura,
                    relacion.NumeroCiclo,
                    relacion.NumeroOrden,
                    estado = "activo"
                })
        });
    }

    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<PlanEstudioResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PlanEstudioResponse>>> ObtenerTodos(
        [FromQuery] bool incluirDesactivados = false,
        CancellationToken cancellationToken = default)
    {
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();

        var query = db.PlanesEstudio
            .AsNoTracking()
            .Include(plan => plan.Carrera)
                .ThenInclude(carrera => carrera.Facultad)
                .ThenInclude(facultad => facultad.Sede)
            .Include(plan => plan.UsuariosParticipantes).ThenInclude(relacion => relacion.Usuario)
            .AsQueryable();

        if (!incluirDesactivados)
        {
            query = query.Where(plan =>
                (plan.EstadoPlan == null
                    || plan.EstadoPlan != EstadoPlanEstudio.Desactivado)
                && plan.Carrera.EstadoRegistro == EstadoRegistro.Activo
                && plan.Carrera.Facultad.EstadoRegistro == EstadoRegistro.Activo
                && plan.Carrera.Facultad.Sede.EstadoRegistro == EstadoRegistro.Activo);
        }

        if (!EsSuper(actor.Rol.NombreRol))
        {
            if (EsAdministrador(actor.Rol.NombreRol))
            {
                query = query.Where(plan => actor.IdFacultad != null
                    && plan.Carrera.IdFacultad == actor.IdFacultad);
            }
            else
            {
                query = query.Where(plan =>
                    db.UsuariosParticipantesPlan.Any(relacion =>
                        relacion.IdPlan == plan.IdPlan && relacion.IdUsuario == actor.IdUsuario));
            }
        }

        var planes = await query
            .OrderBy(plan => plan.IdPlan)
            .ToListAsync(cancellationToken);

        var avances = await db.ObtenerAvancesAsync(
            planes.Select(plan => plan.IdPlan).ToArray(), cancellationToken);
        return Ok(planes.Select(plan => ConAvance(ConvertirRespuesta(plan), avances)).ToList());
    }

    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(PlanEstudioResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PlanEstudioResponse>> ObtenerPorId(
        int id,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();

        var plan = await db.PlanesEstudio
            .AsNoTracking()
            .Include(entity => entity.Carrera)
                .ThenInclude(carrera => carrera.Facultad)
                .ThenInclude(facultad => facultad.Sede)
            .FirstOrDefaultAsync(entity => entity.IdPlan == id, cancellationToken);

        if (plan is null || !await PuedeAccederAsync(actor, plan, cancellationToken))
            return NotFound();
        return Ok(ConvertirRespuesta(plan));
    }

    [HttpPost]
    [ProducesResponseType(typeof(PlanEstudioResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<PlanEstudioResponse>> Crear(
        PlanEstudioRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();
        if (!EsSuper(actor.Rol.NombreRol) && !EsAdministrador(actor.Rol.NombreRol))
            return NotFound();

        var validacion = ValidarEstado(request.EstadoPlan);
        if (validacion is not null)
        {
            return validacion;
        }

        var carreraInvalida = await ValidarCarreraAsync(
            request.IdCarrera,
            cancellationToken);
        if (carreraInvalida is not null)
        {
            return carreraInvalida;
        }
        if (EsAdministrador(actor.Rol.NombreRol)
            && await db.Carreras.AnyAsync(carrera =>
                carrera.IdCarrera == request.IdCarrera
                && carrera.IdFacultad != actor.IdFacultad,
                cancellationToken))
        {
            return NotFound();
        }

        var plan = new PlanEstudio
        {
            EstadoPlan = EstadoPlanEstudio.Borrador
        };
        AplicarCambios(plan, request);

        db.PlanesEstudio.Add(plan);
        await db.SaveChangesAsync(cancellationToken);
        await CargarCarreraAsync(plan, cancellationToken);

        return CreatedAtAction(
            nameof(ObtenerPorId),
            new { id = plan.IdPlan },
            ConvertirRespuesta(plan));
    }

    [HttpPut("{id:int}/estado")]
    public async Task<IActionResult> CambiarEstado(
        int id,
        EstadoPlanRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();
        if (!EsSuper(actor.Rol.NombreRol)) return NotFound();
        var plan = await db.PlanesEstudio.FirstOrDefaultAsync(item => item.IdPlan == id, cancellationToken);
        if (plan is null) return NotFound();
        // Desactivar y reactivar tienen sus propias operaciones, con código y comprobaciones.
        if (plan.EstadoPlan == EstadoPlanEstudio.Desactivado)
            return Conflict(new ProblemDetails { Title = "Reactiva el plan antes de cambiar su estado.", Status = 409 });
        plan.EstadoPlan = request.Estado switch
        {
            "borrador" => EstadoPlanEstudio.Borrador,
            "en_revision" => EstadoPlanEstudio.EnRevision,
            "aprobado" => EstadoPlanEstudio.Aprobado,
            _ => plan.EstadoPlan
        };
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPut("{id:int}")]
    [ProducesResponseType(typeof(PlanEstudioResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PlanEstudioResponse>> Actualizar(
        int id,
        PlanEstudioRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();
        var plan = await db.PlanesEstudio
            .FirstOrDefaultAsync(entity => entity.IdPlan == id, cancellationToken);
        if (plan is null)
        {
            return NotFound();
        }
        if (!await PuedeAccederAsync(actor, plan, cancellationToken)
            || EsUsuarioEstandar(actor.Rol.NombreRol))
            return NotFound();

        if (plan.EstadoPlan == EstadoPlanEstudio.Desactivado)
        {
            return Conflict(new ProblemDetails
            {
                Title = "No se puede editar un plan desactivado.",
                Status = StatusCodes.Status409Conflict
            });
        }

        var validacion = ValidarEstado(request.EstadoPlan);
        if (validacion is not null)
        {
            return validacion;
        }

        var carreraInvalida = await ValidarCarreraAsync(
            request.IdCarrera,
            cancellationToken);
        if (carreraInvalida is not null)
        {
            return carreraInvalida;
        }

        AplicarCambios(plan, request);
        await db.SaveChangesAsync(cancellationToken);
        await CargarCarreraAsync(plan, cancellationToken);

        return Ok(ConvertirRespuesta(plan));
    }

    [HttpPost("{id:int}/codigo-desactivacion")]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> SolicitarCodigoDesactivacion(
        int id,
        [FromServices] IDesactivacionesUniversidadService desactivaciones,
        CancellationToken cancellationToken)
    {
        await desactivaciones.SolicitarCodigoAsync("plan", id, User.IdUsuario(), cancellationToken);
        return Accepted();
    }

    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Desactivar(
        int id,
        ConfirmarDesactivacionPlanRequest request,
        [FromServices] IDesactivacionesUniversidadService desactivaciones,
        CancellationToken cancellationToken)
    {
        await desactivaciones.DesactivarAsync(
            "plan", id, User.IdUsuario(), request.Codigo, cancellationToken);
        return NoContent();
    }

    /// <summary>Reactiva el plan como borrador, sin código.</summary>
    [HttpPut("{id:int}/activar")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Activar(
        int id,
        [FromServices] IDesactivacionesUniversidadService desactivaciones,
        CancellationToken cancellationToken)
    {
        await desactivaciones.ActivarAsync("plan", id, User.IdUsuario(), cancellationToken);
        return NoContent();
    }

    [HttpGet("{id:int}/bloqueos")]
    public async Task<IActionResult> ObtenerBloqueos(int id, CancellationToken cancellationToken)
    {
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();
        var plan = await db.PlanesEstudio.AsNoTracking()
            .Include(item => item.Carrera)
            .FirstOrDefaultAsync(item => item.IdPlan == id, cancellationToken);
        if (plan is null || !await PuedeAccederAsync(actor, plan, cancellationToken))
            return NotFound();

        var usuarioId = actor.IdUsuario.ToString();
        return Ok(locks.ObtenerBloqueos(id, usuarioId, VistasPlan));
    }

    [HttpPost("{id:int}/bloqueos/{vista}")]
    public async Task<IActionResult> AdquirirBloqueo(
        int id,
        string vista,
        CancellationToken cancellationToken)
    {
        if (!VistasPlan.Contains(vista)) return BadRequest();
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();
        var plan = await db.PlanesEstudio.AsNoTracking()
            .Include(item => item.Carrera)
            .FirstOrDefaultAsync(item => item.IdPlan == id, cancellationToken);
        if (plan is null || !await PuedeAccederAsync(actor, plan, cancellationToken))
            return NotFound();
        if (plan.EstadoPlan == EstadoPlanEstudio.Desactivado)
            return Conflict(new ProblemDetails { Title = "No se puede editar un plan desactivado.", Status = 409 });

        var usuarioId = actor.IdUsuario.ToString();
        var resultado = locks.Adquirir(id, vista, usuarioId, actor.NombreCompleto);
        if (!resultado.Adquirido)
            return Conflict(new ProblemDetails { Title = $"Esta sección está siendo editada por {resultado.NombreUsuario}.", Status = 409 });
        return Ok(new { usuarioId, nombreUsuario = actor.NombreCompleto });
    }

    [HttpPut("{id:int}/bloqueos/{vista}/renovar")]
    public async Task<IActionResult> RenovarBloqueo(int id, string vista, CancellationToken cancellationToken)
    {
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();
        if (!locks.Renovar(id, vista, actor.IdUsuario.ToString()))
            return Conflict(new ProblemDetails { Title = "El bloqueo de esta sección ya no está vigente.", Status = 409 });
        return NoContent();
    }

    [HttpDelete("{id:int}/bloqueos/{vista}")]
    public IActionResult LiberarBloqueo(int id, string vista)
    {
        var usuarioId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!string.IsNullOrWhiteSpace(usuarioId))
            locks.Liberar(id, vista, usuarioId);
        return NoContent();
    }

    [HttpPut("{id:int}/secciones/{vista}")]
    public async Task<IActionResult> ActualizarSeccion(
        int id,
        string vista,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        if (!VistasPlan.Contains(vista)) return NotFound();
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();
        var plan = await db.PlanesEstudio
            .Include(item => item.Carrera)
            .FirstOrDefaultAsync(item => item.IdPlan == id, cancellationToken);
        if (plan is null || !await PuedeAccederAsync(actor, plan, cancellationToken))
            return NotFound();
        if (plan.EstadoPlan == EstadoPlanEstudio.Desactivado)
            return Conflict(new ProblemDetails { Title = "No se puede editar un plan desactivado.", Status = 409 });
        var claveConNombreLimitado = vista switch
        {
            "perfil-ingreso" => "perfilesIngreso",
            "perfil-profesional" => "perfilesEgreso",
            "materiales" => "materiales",
            _ => null
        };
        if (claveConNombreLimitado is not null
            && ObtenerArreglo(datos, claveConNombreLimitado)
                .Any(item => ObtenerTexto(item, "titulo")?.Length > 150))
            return BadRequest(new ProblemDetails { Title = "El título no puede superar los 150 caracteres.", Status = 400 });

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        switch (vista)
        {
            case "generalidades-carrera":
                plan.TituloOtorgar = ObtenerTexto(datos, "tituloOtorgar");
                plan.Modalidad = ObtenerModalidad(datos, "modalidad", plan.Modalidad);
                plan.RequisitosIngreso = ObtenerTexto(datos, "requisitosIngreso");
                plan.CicloInicio = ObtenerTexto(datos, "cicloInicio", plan.CicloInicio);
                plan.CicloFin = ObtenerTexto(datos, "cicloFin", plan.CicloFin);
                var duracionSemanas = ObtenerTexto(datos, "duracionSemanas", plan.DuracionSemanas)?.Trim();
                if (duracionSemanas?.Length > 50)
                    return BadRequest(new ProblemDetails { Title = "La duración en semanas no puede superar los 50 caracteres.", Status = 400 });
                plan.DuracionSemanas = duracionSemanas;
                break;
            case "fundamentacion":
                plan.Fundamentacion = ObtenerTexto(datos, "fundamentacion");
                break;
            case "justificacion":
                plan.Justificacion = ObtenerTexto(datos, "justificacion");
                break;
            case "servicio-social":
            case "practicas":
                plan.ServicioSocialPracticasProfesionales = ObtenerTexto(datos, "texto");
                break;
            case "estructura-curricular":
                plan.AsignaturasCicloExtraordinario = ObtenerTexto(datos, "asignaturasCicloExtraordinario");
                plan.IngresosEquivalenciasExtranjero = ObtenerTexto(datos, "ingresosEquivalenciasExtranjero");
                plan.EquivalenciaCreditosUvs = ObtenerTexto(datos, "equivalenciaCreditosUvs");
                plan.ImagenPensum = ObtenerTexto(datos, "imagenPensum");
                break;
            case "tematica-ley":
                var errorTematica = await GuardarTematicaLeyAsync(id, datos, cancellationToken);
                if (errorTematica is not null) return BadRequest(new ProblemDetails { Title = errorTematica, Status = 400 });
                break;
            case "objetivos-carrera":
                await GuardarObjetivosCarreraAsync(
                    id,
                    datos,
                    cancellationToken);
                break;
            case "perfil-ingreso":
                await GuardarPerfilesAsync(id, datos, "perfilesIngreso", ingreso: true, cancellationToken);
                break;
            case "perfil-profesional":
                await GuardarPerfilesAsync(id, datos, "perfilesEgreso", ingreso: false, cancellationToken);
                break;
            case "materiales":
                await GuardarMaterialesAsync(id, datos, cancellationToken);
                break;
            case "programacion-actividades":
                var errorActividades = await GuardarActividadesAsync(id, datos, cancellationToken);
                if (errorActividades is not null) return BadRequest(new ProblemDetails { Title = errorActividades, Status = 400 });
                break;
            case "orientaciones":
                plan.OrientacionMetodologicaTexto = ObtenerTexto(datos, "orientacionMetodologica");
                await GuardarOrientacionesAsync(id, datos, cancellationToken);
                break;
            case "permanencia":
                plan.RequisitosPermanenciaGraduacionTexto = ObtenerTexto(datos, "descripcionGeneral");
                await GuardarRequisitosAsync(id, datos, cancellationToken);
                break;
            case "plan-absorcion":
                plan.PoliticasAbsorcion = ObtenerTexto(datos, "politicas");
                plan.JustificacionAbsorcion = ObtenerTexto(datos, "justificacion");
                var errorAbsorcion = await GuardarPlanAbsorcionAsync(
                    id, plan.Carrera.IdFacultad, datos, cancellationToken);
                if (errorAbsorcion is not null) return BadRequest(new ProblemDetails { Title = errorAbsorcion, Status = 400 });
                break;
            case "evaluacion-aprendizajes":
                await GuardarEvaluacionesAsync(id, datos, cancellationToken);
                break;
            case "matriz-congruencia":
                var errorMatriz = await GuardarMatrizCongruenciaAsync(id, datos, cancellationToken);
                if (errorMatriz is not null) return BadRequest(new ProblemDetails { Title = errorMatriz, Status = 400 });
                break;
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return NoContent();
    }

    [HttpGet("{id:int}/referencias/{vista}")]
    public async Task<IActionResult> ObtenerReferencias(
        int id,
        string vista,
        CancellationToken cancellationToken)
    {
        if (!VistasPlan.Contains(vista)) return NotFound();
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();
        var plan = await db.PlanesEstudio.AsNoTracking()
            .Include(item => item.Carrera)
            .FirstOrDefaultAsync(item => item.IdPlan == id, cancellationToken);
        if (plan is null || !await PuedeAccederAsync(actor, plan, cancellationToken))
            return NotFound();

        var referencias = await db.ReferenciasBibliograficasPlan.AsNoTracking()
            .Where(item => item.IdPlan == id && item.Seccion == vista)
            .OrderBy(item => item.IdReferenciaBibliograficaPlan)
            .ToListAsync(cancellationToken);
        var textos = await ObtenerTextosSeccionAsync(plan, vista, cancellationToken);
        return Ok(referencias
            .Select(item => new ReferenciaPlanResponse(
                item.FragmentoTextoAsociado,
                item.Referencia,
                EstaEscrito(item.FragmentoTextoAsociado, textos)))
            .ToList());
    }

    // Reemplaza las citas de una sección; las de las demás secciones no se tocan.
    [HttpPut("{id:int}/referencias/{vista}")]
    public async Task<IActionResult> ActualizarReferencias(
        int id,
        string vista,
        IReadOnlyList<ReferenciaPlanDto> referencias,
        CancellationToken cancellationToken)
    {
        if (!VistasPlan.Contains(vista)) return NotFound();
        var actor = await ObtenerUsuarioActualAsync(cancellationToken);
        if (actor is null) return Unauthorized();
        var plan = await db.PlanesEstudio.AsNoTracking()
            .Include(item => item.Carrera)
            .FirstOrDefaultAsync(item => item.IdPlan == id, cancellationToken);
        if (plan is null || !await PuedeAccederAsync(actor, plan, cancellationToken))
            return NotFound();
        if (plan.EstadoPlan == EstadoPlanEstudio.Desactivado)
            return Conflict(new ProblemDetails { Title = "No se puede editar un plan desactivado.", Status = 409 });
        if (referencias.Any(item => string.IsNullOrWhiteSpace(item.Fragmento) || string.IsNullOrWhiteSpace(item.Cita)))
            return BadRequest(new ProblemDetails { Title = "Cada referencia debe tener el fragmento del texto y la cita.", Status = 400 });

        var textos = await ObtenerTextosSeccionAsync(plan, vista, cancellationToken);
        for (var i = 0; i < referencias.Count; i++)
        {
            if (!EstaEscrito(referencias[i].Fragmento, textos))
                return BadRequest(new ProblemDetails
                {
                    Title = $"El fragmento de la referencia {i + 1} no está escrito en esta sección. Cópialo tal como aparece y, si el texto es nuevo, guarda primero la sección.",
                    Status = 400
                });
        }

        var actuales = await db.ReferenciasBibliograficasPlan
            .Where(item => item.IdPlan == id && item.Seccion == vista)
            .ToListAsync(cancellationToken);
        db.ReferenciasBibliograficasPlan.RemoveRange(actuales);
        db.ReferenciasBibliograficasPlan.AddRange(referencias.Select(item => new ReferenciaBibliograficaPlan
        {
            IdPlan = id,
            Seccion = vista,
            FragmentoTextoAsociado = item.Fragmento.Trim(),
            Referencia = item.Cita.Trim()
        }));
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    // Se ignoran las diferencias de espacios y saltos de línea; lo demás debe coincidir.
    private static bool EstaEscrito(string fragmento, IEnumerable<string?> textos)
    {
        var buscado = UnificarEspacios(fragmento);
        return textos.Any(texto => texto is not null
            && UnificarEspacios(texto).Contains(buscado, StringComparison.Ordinal));
    }

    private static string UnificarEspacios(string texto) =>
        Regex.Replace(texto.Normalize(), @"\s+", " ").Trim();

    // Textos guardados que el usuario ve en cada sección del plan.
    private async Task<IReadOnlyList<string?>> ObtenerTextosSeccionAsync(
        PlanEstudio plan,
        string vista,
        CancellationToken cancellationToken)
    {
        var id = plan.IdPlan;
        switch (vista)
        {
            case "generalidades-carrera":
                return [plan.TituloOtorgar, plan.DuracionSemanas, plan.RequisitosIngreso];
            case "fundamentacion":
                return [plan.Fundamentacion];
            case "justificacion":
                return [plan.Justificacion];
            case "practicas":
                return [plan.ServicioSocialPracticasProfesionales];
            case "estructura-curricular":
                return [plan.AsignaturasCicloExtraordinario, plan.IngresosEquivalenciasExtranjero, plan.EquivalenciaCreditosUvs];
            case "objetivos-carrera":
                return await db.ObjetivosCarrera.Where(item => item.IdPlan == id)
                    .Select(item => (string?)item.DescripcionObjetivo).ToListAsync(cancellationToken);
            case "perfil-ingreso":
                var ingreso = await db.PerfilesIngreso.Where(item => item.PerfilCurricular.IdPlan == id)
                    .Select(item => new { item.Nombre, item.Descripcion }).ToListAsync(cancellationToken);
                return ingreso.SelectMany(item => new[] { item.Nombre, item.Descripcion }).ToList();
            case "perfil-profesional":
                var egreso = await db.PerfilesEgreso.Where(item => item.PerfilCurricular.IdPlan == id)
                    .Select(item => new { item.Nombre, item.Descripcion }).ToListAsync(cancellationToken);
                return egreso.SelectMany(item => new[] { item.Nombre, item.Descripcion }).ToList();
            case "materiales":
                var materiales = await db.MaterialesDidacticos.Where(item => item.IdPlan == id)
                    .Select(item => new { item.Nombre, item.Descripcion }).ToListAsync(cancellationToken);
                return materiales.SelectMany(item => new[] { item.Nombre, item.Descripcion }).ToList();
            case "orientaciones":
                var orientaciones = await db.OrientacionesMetodologicas.Where(item => item.IdPlan == id)
                    .Select(item => new { item.Nombre, item.Descripcion }).ToListAsync(cancellationToken);
                return [plan.OrientacionMetodologicaTexto,
                    .. orientaciones.SelectMany(item => new[] { item.Nombre, item.Descripcion })];
            case "evaluacion-aprendizajes":
                var evaluaciones = await db.EvaluacionesAprendizaje.Where(item => item.IdPlan == id)
                    .Select(item => new { item.Nombre, item.Descripcion }).ToListAsync(cancellationToken);
                return evaluaciones.SelectMany(item => new[] { item.Nombre, item.Descripcion }).ToList();
            case "permanencia":
                var requisitos = await db.RequisitosPermanenciaGraduacion.Where(item => item.IdPlan == id)
                    .Select(item => new { item.Nombre, item.Descripcion }).ToListAsync(cancellationToken);
                return [plan.RequisitosPermanenciaGraduacionTexto,
                    .. requisitos.SelectMany(item => new[] { item.Nombre, item.Descripcion })];
            case "tematica-ley":
                var tematicas = await db.TematicasLey.Where(item => item.IdPlan == id)
                    .Select(item => new { item.Nombre, item.Legislacion, item.OtrasEstrategias }).ToListAsync(cancellationToken);
                return tematicas.SelectMany(item => new[] { item.Nombre, item.Legislacion, item.OtrasEstrategias }).ToList();
            case "plan-absorcion":
                var pares = await db.PlanesAbsorcion.Where(item => item.IdPlan == id)
                    .Select(item => new { Absorbe = item.Asignatura.NombreAsignatura, Absorbida = item.AsignaturaEquivalente.NombreAsignatura })
                    .ToListAsync(cancellationToken);
                // La tabla de absorción muestra todas las asignaturas del plan.
                var nombresPlan = await db.PlanesAsignaturas.Where(item => item.IdPlan == id)
                    .Select(item => item.Asignatura.NombreAsignatura).ToListAsync(cancellationToken);
                return [plan.PoliticasAbsorcion, plan.JustificacionAbsorcion,
                    .. pares.SelectMany(item => new[] { item.Absorbe, item.Absorbida }), .. nombresPlan];
            case "programacion-actividades":
                var areas = await db.ActividadesAreas.AsNoTracking().Include(item => item.Actividades)
                    .Where(item => item.IdPlan == id).ToListAsync(cancellationToken);
                return areas.SelectMany(area => area.Actividades
                    .SelectMany(item => new[] { item.NombreActividad, item.ResponsableImplementacion, item.Observacion })
                    .Prepend(area.NombreArea)).ToList();
            case "programas-asignatura":
                return await db.PlanesAsignaturas.Where(item => item.IdPlan == id)
                    .Select(item => (string?)(item.Asignatura.CodigoAsignatura + " · " + item.Asignatura.NombreAsignatura))
                    .ToListAsync(cancellationToken);
            case "matriz-congruencia":
                return await db.MatricesCongruencia.Where(item => item.IdPlan == id)
                    .Select(item => (string?)item.CompetenciaDiagnostico).ToListAsync(cancellationToken);
            default:
                return [];
        }
    }

    private static readonly string[] VistasPlan =
    [
        "generalidades-carrera", "fundamentacion", "justificacion", "objetivos-carrera",
        "perfil-ingreso", "perfil-profesional", "estructura-curricular", "programas-asignatura",
        "materiales", "practicas", "orientaciones", "evaluacion-aprendizajes",
        "permanencia", "tematica-ley", "plan-absorcion", "programacion-actividades",
        "matriz-congruencia"
    ];

    private async Task GuardarObjetivosCarreraAsync(
        int idPlan,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        var objetivoGeneral = ObtenerTexto(datos, "objetivoGeneral")?.Trim();
        var objetivosEspecificos = datos.TryGetValue("objetivosEspecificos", out var elemento)
            && elemento.ValueKind == JsonValueKind.Array
                ? elemento.EnumerateArray()
                    .Where(item => item.ValueKind == JsonValueKind.String)
                    .Select(item => item.GetString()?.Trim())
                    .Where(item => !string.IsNullOrWhiteSpace(item))
                    .Select(item => item!)
                    .ToArray()
                : [];

        if (string.IsNullOrWhiteSpace(objetivoGeneral))
        {
            throw new InvalidOperationException("El objetivo general no puede estar vacío.");
        }

        var actuales = await db.ObjetivosCarrera
            .Where(item => item.IdPlan == idPlan)
            .ToListAsync(cancellationToken);
        var generalActual = actuales.FirstOrDefault(item => item.TipoObjetivo == TipoObjetivo.General);
        if (generalActual is null)
        {
            db.ObjetivosCarrera.Add(new ObjetivoCarrera
            {
                IdPlan = idPlan,
                TipoObjetivo = TipoObjetivo.General,
                DescripcionObjetivo = objetivoGeneral
            });
        }
        else
        {
            generalActual.DescripcionObjetivo = objetivoGeneral;
        }

        var especificosActuales = actuales
            .Where(item => item.TipoObjetivo == TipoObjetivo.Especifico)
            .ToList();

        for (var i = 0; i < objetivosEspecificos.Length; i++)
        {
            if (i < especificosActuales.Count)
            {
                especificosActuales[i].DescripcionObjetivo = objetivosEspecificos[i];
            }
            else
            {
                db.ObjetivosCarrera.Add(new ObjetivoCarrera
                {
                    IdPlan = idPlan,
                    TipoObjetivo = TipoObjetivo.Especifico,
                    DescripcionObjetivo = objetivosEspecificos[i]
                });
            }
        }

        if (especificosActuales.Count > objetivosEspecificos.Length)
        {
            var sobrantes = especificosActuales.Skip(objetivosEspecificos.Length).ToArray();
            var idsSobrantes = sobrantes.Select(item => item.IdObjetivoCarrera).ToArray();
            var matricesSobrantes = await db.MatricesCongruencia
                .Where(item => idsSobrantes.Contains(item.IdObjetivoCarrera))
                .ToListAsync(cancellationToken);
            if (matricesSobrantes.Count > 0)
            {
                var idsMatrices = matricesSobrantes.Select(item => item.IdMatrizCongruencia).ToArray();
                var relaciones = await db.MatricesCongruenciaAsignatura
                    .Where(item => idsMatrices.Contains(item.IdMatrizCongruencia))
                    .ToListAsync(cancellationToken);
                db.MatricesCongruenciaAsignatura.RemoveRange(relaciones);
                db.MatricesCongruencia.RemoveRange(matricesSobrantes);
            }
            db.ObjetivosCarrera.RemoveRange(sobrantes);
        }
    }

    private async Task GuardarPerfilesAsync(
        int idPlan,
        Dictionary<string, JsonElement> datos,
        string clave,
        bool ingreso,
        CancellationToken cancellationToken)
    {
        var perfiles = ObtenerArreglo(datos, clave)
            .Select(item => new
            {
                Nombre = ObtenerTexto(item, "titulo"),
                Descripcion = ObtenerTexto(item, "descripcion") ?? string.Empty
            })
            .ToArray();
        // Ingreso y egreso comparten el mismo perfil curricular: solo se reemplazan
        // los registros de la sección que se está guardando.
        var existentes = await db.PerfilesCurriculares
            .Where(item => item.IdPlan == idPlan)
            .OrderBy(item => item.IdPerfilCurricular)
            .ToListAsync(cancellationToken);
        var idsPerfiles = existentes.Select(perfil => perfil.IdPerfilCurricular).ToArray();
        if (ingreso)
        {
            db.PerfilesIngreso.RemoveRange(await db.PerfilesIngreso
                .Where(item => idsPerfiles.Contains(item.IdPerfilCurricular))
                .ToListAsync(cancellationToken));
        }
        else
        {
            db.PerfilesEgreso.RemoveRange(await db.PerfilesEgreso
                .Where(item => idsPerfiles.Contains(item.IdPerfilCurricular))
                .ToListAsync(cancellationToken));
        }

        if (perfiles.Length == 0) return;
        var perfilCurricular = existentes.FirstOrDefault();
        if (perfilCurricular is null)
        {
            perfilCurricular = new PerfilCurricular { IdPlan = idPlan };
            db.PerfilesCurriculares.Add(perfilCurricular);
        }

        foreach (var item in perfiles)
        {
            if (ingreso)
            {
                db.PerfilesIngreso.Add(new PerfilIngreso
                {
                    PerfilCurricular = perfilCurricular,
                    Nombre = item.Nombre,
                    Descripcion = item.Descripcion
                });
            }
            else
            {
                db.PerfilesEgreso.Add(new PerfilEgreso
                {
                    PerfilCurricular = perfilCurricular,
                    Nombre = item.Nombre,
                    Descripcion = item.Descripcion
                });
            }
        }
    }

    private async Task GuardarMaterialesAsync(
        int idPlan,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        var existentes = await db.MaterialesDidacticos
            .Where(item => item.IdPlan == idPlan)
            .ToListAsync(cancellationToken);
        db.MaterialesDidacticos.RemoveRange(existentes);

        foreach (var item in ObtenerArreglo(datos, "materiales"))
        {
            db.MaterialesDidacticos.Add(new MaterialDidactico
            {
                IdPlan = idPlan,
                Nombre = ObtenerTexto(item, "titulo"),
                Descripcion = ObtenerTexto(item, "descripcion"),
                Imagen = ObtenerTexto(item, "imagen")
            });
        }
    }

    private async Task GuardarOrientacionesAsync(
        int idPlan,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        var existentes = await db.OrientacionesMetodologicas
            .Where(item => item.IdPlan == idPlan)
            .ToListAsync(cancellationToken);
        db.OrientacionesMetodologicas.RemoveRange(existentes);
        foreach (var item in ObtenerArreglo(datos, "orientaciones"))
        {
            db.OrientacionesMetodologicas.Add(new OrientacionMetodologica
            {
                IdPlan = idPlan,
                Nombre = ObtenerTexto(item, "titulo"),
                Descripcion = ObtenerTexto(item, "descripcion")
            });
        }
    }

    private async Task GuardarEvaluacionesAsync(
        int idPlan,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        var existentes = await db.EvaluacionesAprendizaje
            .Where(item => item.IdPlan == idPlan)
            .ToListAsync(cancellationToken);
        db.EvaluacionesAprendizaje.RemoveRange(existentes);
        foreach (var item in ObtenerArreglo(datos, "evaluacionAprendizajes"))
        {
            db.EvaluacionesAprendizaje.Add(new EvaluacionAprendizaje
            {
                IdPlan = idPlan,
                Nombre = ObtenerTexto(item, "titulo"),
                Descripcion = ObtenerTexto(item, "descripcion")
            });
        }
    }

    private async Task GuardarRequisitosAsync(
        int idPlan,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        var existentes = await db.RequisitosPermanenciaGraduacion
            .Where(item => item.IdPlan == idPlan)
            .ToListAsync(cancellationToken);
        db.RequisitosPermanenciaGraduacion.RemoveRange(existentes);
        foreach (var item in ObtenerArreglo(datos, "requisitos"))
        {
            db.RequisitosPermanenciaGraduacion.Add(new RequisitoPermanenciaGraduacion
            {
                IdPlan = idPlan,
                Nombre = ObtenerTexto(item, "titulo"),
                Descripcion = ObtenerTexto(item, "descripcion")
            });
        }
    }

    private async Task<string?> GuardarTematicaLeyAsync(
        int idPlan,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        var asignaturasPlan = await db.PlanesAsignaturas
            .Where(item => item.IdPlan == idPlan)
            .Select(item => item.IdAsignatura)
            .ToArrayAsync(cancellationToken);
        var bloques = ObtenerArreglo(datos, "tematicaLey").Select(item => new
        {
            Nombre = ObtenerTexto(item, "tematica"),
            Legislacion = ObtenerTexto(item, "legislacion"),
            Estrategias = ObtenerTexto(item, "estrategias"),
            Asignaturas = ObtenerArreglo(item, "asignaturasSeleccionadas")
                .Select(asignatura => asignatura.ValueKind == JsonValueKind.Number
                    ? asignatura.GetInt32()
                    : int.TryParse(asignatura.GetString(), out var idAsignatura) ? idAsignatura : 0)
                .Where(idAsignatura => idAsignatura > 0)
                .Distinct()
                .ToArray()
        }).ToArray();
        if (bloques.SelectMany(item => item.Asignaturas).Except(asignaturasPlan).Any())
            return "Las temáticas solo pueden vincularse con asignaturas agregadas a este plan.";

        var existentes = await db.TematicasLey
            .Where(item => item.IdPlan == idPlan)
            .ToListAsync(cancellationToken);
        db.TematicasLey.RemoveRange(existentes);
        foreach (var bloque in bloques)
        {
            IEnumerable<int?> asignaturas = bloque.Asignaturas.Length == 0
                ? new int?[] { null }
                : bloque.Asignaturas.Select(idAsignatura => (int?)idAsignatura);
            foreach (var idAsignatura in asignaturas)
            {
                db.TematicasLey.Add(new TematicaLey
                {
                    IdPlan = idPlan,
                    IdAsignatura = idAsignatura,
                    Nombre = bloque.Nombre,
                    Legislacion = bloque.Legislacion,
                    OtrasEstrategias = bloque.Estrategias
                });
            }
        }
        return null;
    }

    private async Task<string?> GuardarPlanAbsorcionAsync(
        int idPlan,
        int idFacultad,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        var pares = ObtenerArreglo(datos, "pares").Select(item => new
        {
            Absorbe = ObtenerEntero(item, "absorbe"),
            Absorbida = ObtenerEntero(item, "absorbida")
        }).ToArray();
        if (pares.Any(item => item.Absorbe is null || item.Absorbida is null || item.Absorbe == item.Absorbida))
            return "Cada par de absorción debe contener dos asignaturas válidas y distintas.";
        if (pares.Select(item => item.Absorbe).Distinct().Count() != pares.Length
            || pares.Select(item => item.Absorbida).Distinct().Count() != pares.Length)
            return "Una asignatura no puede repetirse en la misma columna de pares de absorción.";
        var idsAsignaturasPlan = await db.PlanesAsignaturas
            .Where(item => item.IdPlan == idPlan)
            .Select(item => item.IdAsignatura)
            .ToArrayAsync(cancellationToken);
        if (pares.Any(item => !idsAsignaturasPlan.Contains(item.Absorbe!.Value)))
            return "La asignatura que absorbe debe pertenecer al plan actual.";
        var idsNecesarios = pares.Select(item => item.Absorbida!.Value).Distinct().ToArray();
        if (idsNecesarios.Length > 0
            && await db.Asignaturas
                .Where(item => idsNecesarios.Contains(item.IdAsignatura)
                    && item.EstadoAsignatura == EstadoAsignatura.Activo
                    && (item.IdFacultad == idFacultad
                        || item.Carreras.Any(relacion => relacion.Carrera.IdFacultad == idFacultad)))
                .CountAsync(cancellationToken) != idsNecesarios.Length)
            return "Una o más asignaturas equivalentes no existen.";

        var existentes = await db.PlanesAbsorcion
            .Where(item => item.IdPlan == idPlan)
            .ToListAsync(cancellationToken);
        db.PlanesAbsorcion.RemoveRange(existentes);
        foreach (var par in pares)
        {
            db.PlanesAbsorcion.Add(new PlanAbsorcion
            {
                IdPlan = idPlan,
                IdAsignatura = par.Absorbe!.Value,
                IdAsignaturaEquivalente = par.Absorbida!.Value
            });
        }
        return null;
    }

    private async Task<string?> GuardarMatrizCongruenciaAsync(
        int idPlan,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        var matrices = ObtenerArreglo(datos, "matrizCongruencia").Select(item => new
        {
            IdObjetivo = ObtenerEntero(item, "idObjetivoCarrera"),
            Competencia = ObtenerTexto(item, "competencia") ?? string.Empty,
            Asignaturas = ObtenerArreglo(item, "asignaturasSeleccionadas")
                .Select(asignatura => asignatura.ValueKind == JsonValueKind.Number
                    ? asignatura.GetInt32().ToString(CultureInfo.InvariantCulture)
                    : asignatura.GetString()?.Trim() ?? string.Empty)
                .Where(codigo => !string.IsNullOrWhiteSpace(codigo))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToArray()
        }).ToArray();

        var objetivos = await db.ObjetivosCarrera
            .Where(item => item.IdPlan == idPlan && item.TipoObjetivo == TipoObjetivo.Especifico)
            .Select(item => item.IdObjetivoCarrera)
            .ToArrayAsync(cancellationToken);
        if (matrices.Any(item => item.IdObjetivo is null || !objetivos.Contains(item.IdObjetivo.Value)))
            return "La matriz solo puede vincularse con objetivos específicos de este plan.";

        var asignaturas = await db.PlanesAsignaturas.AsNoTracking()
            .Include(item => item.Asignatura)
            .Where(item => item.IdPlan == idPlan)
            .Select(item => new { item.IdAsignatura, item.Asignatura.CodigoAsignatura })
            .ToListAsync(cancellationToken);
        var referencias = matrices.SelectMany(item => item.Asignaturas).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var idsPorCodigo = asignaturas.ToDictionary(item => item.CodigoAsignatura, item => item.IdAsignatura, StringComparer.OrdinalIgnoreCase);
        if (referencias.Any(referencia =>
                !int.TryParse(referencia, out var idAsignatura)
                    ? !idsPorCodigo.ContainsKey(referencia)
                    : !asignaturas.Any(item => item.IdAsignatura == idAsignatura)))
            return "La matriz solo puede vincular asignaturas agregadas a este plan.";

        var existentes = await db.MatricesCongruencia
            .Where(item => item.IdPlan == idPlan)
            .ToListAsync(cancellationToken);
        var idsMatrices = existentes.Select(item => item.IdMatrizCongruencia).ToArray();
        var relaciones = await db.MatricesCongruenciaAsignatura
            .Where(item => idsMatrices.Contains(item.IdMatrizCongruencia))
            .ToListAsync(cancellationToken);
        db.MatricesCongruenciaAsignatura.RemoveRange(relaciones);
        db.MatricesCongruencia.RemoveRange(existentes);
        foreach (var item in matrices)
        {
            var matriz = new MatrizCongruencia
            {
                IdPlan = idPlan,
                IdObjetivoCarrera = item.IdObjetivo!.Value,
                CompetenciaDiagnostico = item.Competencia
            };
            foreach (var referencia in item.Asignaturas)
            {
                var idAsignatura = int.TryParse(referencia, out var parsedId)
                    ? parsedId
                    : idsPorCodigo[referencia];
                matriz.Asignaturas.Add(new MatrizCongruenciaAsignatura { IdAsignatura = idAsignatura });
            }
            db.MatricesCongruencia.Add(matriz);
        }
        return null;
    }

    private async Task<string?> GuardarActividadesAsync(
        int idPlan,
        Dictionary<string, JsonElement> datos,
        CancellationToken cancellationToken)
    {
        var areas = new List<ActividadesArea>();
        foreach (var itemArea in ObtenerArreglo(datos, "programacionActividades"))
        {
            var area = new ActividadesArea
            {
                IdPlan = idPlan,
                NombreArea = ObtenerTexto(itemArea, "nombreArea")
            };
            var actividades = ObtenerArreglo(itemArea, "actividades").ToArray();
            for (var index = 0; index < actividades.Length; index++)
            {
                var actividad = actividades[index];
                var inicio = ObtenerTexto(actividad, "fechaInicio");
                var fin = ObtenerTexto(actividad, "fechaFin");
                if (!DateTime.TryParseExact(inicio, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var fechaInicio)
                    || !DateTime.TryParseExact(fin, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var fechaFin))
                    return "Cada actividad debe tener un mes de inicio y finalización válidos.";
                var responsable = ObtenerTexto(actividad, "responsable");
                if (string.IsNullOrWhiteSpace(responsable))
                    return "Cada actividad debe indicar un responsable de implementación.";
                if (fechaFin < fechaInicio)
                    return "La fecha de finalización no puede ser anterior a la fecha de inicio.";
                area.Actividades.Add(new Actividad
                {
                    NumeroActividad = (index + 1).ToString(CultureInfo.InvariantCulture),
                    NombreActividad = ObtenerTexto(actividad, "actividad"),
                    FechaInicio = fechaInicio,
                    FechaFin = fechaFin,
                    ResponsableImplementacion = responsable,
                    Observacion = ObtenerTexto(actividad, "observaciones")
                });
            }
            areas.Add(area);
        }

        var existentes = await db.ActividadesAreas
            .Include(item => item.Actividades)
            .Where(item => item.IdPlan == idPlan)
            .ToListAsync(cancellationToken);
        db.Actividades.RemoveRange(existentes.SelectMany(item => item.Actividades));
        db.ActividadesAreas.RemoveRange(existentes);
        db.ActividadesAreas.AddRange(areas);
        return null;
    }

    private static IReadOnlyList<JsonElement> ObtenerArreglo(
        Dictionary<string, JsonElement> datos,
        string clave) =>
        datos.TryGetValue(clave, out var elemento) && elemento.ValueKind == JsonValueKind.Array
            ? elemento.EnumerateArray().ToArray()
            : [];

    private static IReadOnlyList<JsonElement> ObtenerArreglo(JsonElement objeto, string clave) =>
        objeto.ValueKind == JsonValueKind.Object
        && objeto.TryGetProperty(clave, out var elemento)
        && elemento.ValueKind == JsonValueKind.Array
            ? elemento.EnumerateArray().ToArray()
            : [];

    private static string? ObtenerTexto(JsonElement objeto, string clave) =>
        objeto.ValueKind == JsonValueKind.Object
        && objeto.TryGetProperty(clave, out var elemento)
        && elemento.ValueKind == JsonValueKind.String
            ? elemento.GetString()
            : null;

    private static int? ObtenerEntero(JsonElement objeto, string clave) =>
        objeto.ValueKind == JsonValueKind.Object
        && objeto.TryGetProperty(clave, out var elemento)
        && elemento.ValueKind == JsonValueKind.Number
        && elemento.TryGetInt32(out var valor)
            ? valor
            : null;

    private async Task<Usuario?> ObtenerUsuarioActualAsync(CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var idUsuario))
            return null;
        return await db.Usuarios.AsNoTracking()
            .Include(usuario => usuario.Rol)
            .FirstOrDefaultAsync(usuario =>
                usuario.IdUsuario == idUsuario
                && usuario.EstadoCuenta == EstadoCuenta.Activo,
                cancellationToken);
    }

    private async Task<bool> PuedeAccederAsync(
        Usuario actor,
        PlanEstudio plan,
        CancellationToken cancellationToken)
    {
        if (EsSuper(actor.Rol.NombreRol)) return true;
        if (EsAdministrador(actor.Rol.NombreRol))
            return actor.IdFacultad == plan.Carrera.IdFacultad;
        return EsUsuarioEstandar(actor.Rol.NombreRol)
            && await db.UsuariosParticipantesPlan.AnyAsync(relacion =>
                relacion.IdPlan == plan.IdPlan
                && relacion.IdUsuario == actor.IdUsuario,
                cancellationToken);
    }

    private static bool EsSuper(string nombreRol) =>
        string.Equals(nombreRol, "SUPER_USUARIO", StringComparison.OrdinalIgnoreCase);
    private static bool EsAdministrador(string nombreRol) =>
        string.Equals(nombreRol, "ADMINISTRADOR", StringComparison.OrdinalIgnoreCase);
    private static bool EsUsuarioEstandar(string nombreRol) =>
        string.Equals(nombreRol, "USUARIO", StringComparison.OrdinalIgnoreCase)
        || string.Equals(nombreRol, "USUARIO_ESTANDAR", StringComparison.OrdinalIgnoreCase);

    private static string? ObtenerTexto(
        Dictionary<string, JsonElement> datos,
        string clave,
        string? valorPredeterminado = null)
    {
        if (!datos.TryGetValue(clave, out var elemento))
            return valorPredeterminado;
        return elemento.ValueKind == JsonValueKind.String ? elemento.GetString() : valorPredeterminado;
    }

    private static ModalidadPlanEstudio ObtenerModalidad(
        Dictionary<string, JsonElement> datos,
        string clave,
        ModalidadPlanEstudio actual)
    {
        var valor = ObtenerTexto(datos, clave);
        return valor?.Trim().ToLowerInvariant() switch
        {
            "presencial" => ModalidadPlanEstudio.Presencial,
            "semipresencial" => ModalidadPlanEstudio.Semipresencial,
            "nopresencial" => ModalidadPlanEstudio.NoPresencial,
            _ => actual
        };
    }

    private async Task<BadRequestObjectResult?> ValidarCarreraAsync(
        int idCarrera,
        CancellationToken cancellationToken)
    {
        if (!await db.Carreras.AnyAsync(
                carrera => carrera.IdCarrera == idCarrera
                    && carrera.EstadoRegistro == EstadoRegistro.Activo
                    && carrera.Facultad.EstadoRegistro == EstadoRegistro.Activo
                    && carrera.Facultad.Sede.EstadoRegistro == EstadoRegistro.Activo,
                cancellationToken))
        {
            return BadRequest(new ProblemDetails
            {
                Title = "La carrera indicada no existe o está inactiva.",
                Status = StatusCodes.Status400BadRequest
            });
        }

        return null;
    }

    private BadRequestObjectResult? ValidarEstado(string? estado)
    {
        if (estado is null or "borrador" or "en_revision" or "aprobado" or "saliente_historico")
        {
            return null;
        }

        return BadRequest(new ProblemDetails
        {
            Title = "El estado del plan no es válido. Use borrador, en_revision, aprobado o saliente_historico.",
            Status = StatusCodes.Status400BadRequest
        });
    }

    private async Task CargarCarreraAsync(
        PlanEstudio plan,
        CancellationToken cancellationToken)
    {
        await db.Entry(plan).Reference(entity => entity.Carrera).LoadAsync(cancellationToken);
    }

    private static void AplicarCambios(PlanEstudio plan, PlanEstudioRequest request)
    {
        plan.IdCarrera = request.IdCarrera;
        plan.Modalidad = request.Modalidad switch
        {
            "presencial" => ModalidadPlanEstudio.Presencial,
            "semipresencial" => ModalidadPlanEstudio.Semipresencial,
            "nopresencial" => ModalidadPlanEstudio.NoPresencial,
            _ => throw new InvalidOperationException(
                $"Modalidad de plan no soportada: {request.Modalidad}.")
        };
        plan.CicloInicio = request.CicloInicio.Trim();
        plan.CicloFin = request.CicloFin.Trim();
        plan.DuracionSemanas = request.DuracionSemanas?.Trim();
        plan.FechaAprobacion = request.FechaAprobacion;
        if (request.EstadoPlan is not null)
        {
            plan.EstadoPlan = request.EstadoPlan switch
            {
                "borrador" => EstadoPlanEstudio.Borrador,
                "en_revision" => EstadoPlanEstudio.EnRevision,
                "aprobado" => EstadoPlanEstudio.Aprobado,
                "saliente_historico" => EstadoPlanEstudio.SalienteHistorico,
                _ => throw new InvalidOperationException(
                    $"Estado de plan no soportado: {request.EstadoPlan}.")
            };
        }

        plan.ImagenPensum = request.ImagenPensum;
        plan.Fundamentacion = request.Fundamentacion;
        plan.Justificacion = request.Justificacion;
        plan.Diagnostico = request.Diagnostico;
        plan.PoliticasImplementacion = request.PoliticasImplementacion;
        plan.TituloOtorgar = request.TituloOtorgar;
        plan.RequisitosIngreso = request.RequisitosIngreso;
        plan.RequisitosServicioSocial = request.RequisitosServicioSocial;
        plan.RequisitosPermanenciaGraduacionTexto = request.RequisitosPermanenciaGraduacion;
        plan.AsignaturasCicloExtraordinario = request.AsignaturasCicloExtraordinario;
        plan.IngresosEquivalenciasExtranjero = request.IngresosEquivalenciasExtranjero;
        plan.EquivalenciaCreditosUvs = request.EquivalenciaCreditosUvs;
        plan.PoliticasAbsorcion = request.PoliticasAbsorcion;
        plan.JustificacionAbsorcion = request.JustificacionAbsorcion;
        plan.ServicioSocialPracticasProfesionales = request.ServicioSocialPracticasProfesionales;
        plan.OrientacionMetodologicaTexto = request.OrientacionMetodologica;
    }

    private static PlanEstudioResponse ConAvance(
        PlanEstudioResponse plan,
        Dictionary<int, AvancePlan> avances) =>
        avances.TryGetValue(plan.IdPlan, out var avance)
            ? plan with
            {
                SeccionesCompletas = avance.SeccionesCompletas,
                AsignaturasVinculadas = avance.AsignaturasVinculadas
            }
            : plan;

    private static PlanEstudioResponse ConvertirRespuesta(PlanEstudio plan) =>
        new(
            plan.IdPlan,
            plan.IdCarrera,
            plan.Carrera?.NombreCarrera,
            plan.Modalidad switch
            {
                ModalidadPlanEstudio.Presencial => "presencial",
                ModalidadPlanEstudio.Semipresencial => "semipresencial",
                ModalidadPlanEstudio.NoPresencial => "nopresencial",
                _ => throw new InvalidOperationException(
                    $"Modalidad de plan no soportada: {plan.Modalidad}.")
            },
            plan.CicloInicio,
            plan.CicloFin,
            plan.FechaAprobacion,
            plan.EstadoPlan switch
            {
                EstadoPlanEstudio.Borrador => "borrador",
                EstadoPlanEstudio.EnRevision => "en_revision",
                EstadoPlanEstudio.Aprobado => "aprobado",
                EstadoPlanEstudio.SalienteHistorico => "saliente_historico",
                EstadoPlanEstudio.Desactivado => "desactivado",
                null => "borrador",
                _ => throw new InvalidOperationException(
                    $"Estado de plan no soportado: {plan.EstadoPlan}.")
            },
            plan.ImagenPensum,
            plan.Fundamentacion,
            plan.Justificacion,
            plan.Diagnostico,
            plan.PoliticasImplementacion,
            plan.TituloOtorgar,
            plan.RequisitosIngreso,
            plan.RequisitosServicioSocial,
            plan.RequisitosPermanenciaGraduacionTexto,
            plan.AsignaturasCicloExtraordinario,
            plan.IngresosEquivalenciasExtranjero,
            plan.EquivalenciaCreditosUvs,
            plan.PoliticasAbsorcion,
            plan.JustificacionAbsorcion,
            plan.ServicioSocialPracticasProfesionales,
            plan.OrientacionMetodologicaTexto,
            plan.Carrera?.IdFacultad,
            plan.Carrera?.Facultad?.NombreFacultad,
            plan.Carrera?.Facultad?.IdSede,
            plan.Carrera?.Facultad?.Sede?.NombreSede,
            plan.DuracionSemanas,
            plan.UsuariosParticipantes.Select(relacion => relacion.Usuario.NombreCompleto).ToArray());

}
