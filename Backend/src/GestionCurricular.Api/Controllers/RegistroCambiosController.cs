using System.Linq.Expressions;
using GestionCurricular.Api.Contracts;
using GestionCurricular.Api.Seguridad;
using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Api.Controllers;

/// <summary>Auditoría de solo lectura, exclusiva del superusuario.</summary>
[ApiController]
[Authorize]
[SoloSuperUsuario]
[Route("api/registro-cambios")]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
public sealed class RegistroCambiosController(GestionCurricularDbContext db) : ControllerBase
{
    private const int LargoExtracto = 160;

    [HttpGet]
    public async Task<ActionResult<PaginaRegistroCambiosResponse>> Listar(
        [FromQuery] FiltroRegistroCambios filtro,
        CancellationToken cancellationToken)
    {
        var consulta = db.RegistrosCambios.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(filtro.Usuario))
        {
            var usuario = Patron(filtro.Usuario);
            consulta = consulta.Where(item =>
                EF.Functions.Like(item.Usuario.NombreCompleto, usuario)
                || EF.Functions.Like(item.Usuario.Correo, usuario));
        }
        if (!string.IsNullOrWhiteSpace(filtro.Titulo))
        {
            var titulo = Patron(filtro.Titulo);
            consulta = consulta.Where(item => EF.Functions.Like(item.TituloCambio, titulo));
        }
        if (!string.IsNullOrWhiteSpace(filtro.Tipo))
            consulta = consulta.Where(item => item.TipoCambio == filtro.Tipo);
        if (filtro.Desde is { } desde)
        {
            var inicio = desde.UtcDateTime;
            consulta = consulta.Where(item => item.FechaHora >= inicio);
        }
        if (filtro.Hasta is { } hasta)
        {
            var fin = hasta.UtcDateTime;
            consulta = consulta.Where(item => item.FechaHora < fin);
        }

        var total = await consulta.CountAsync(cancellationToken);
        var filas = await consulta
            .OrderByDescending(item => item.IdRegistroCambio)
            .Skip((filtro.Pagina - 1) * filtro.Tamano)
            .Take(filtro.Tamano)
            .Select(Proyectar(LargoExtracto))
            .ToListAsync(cancellationToken);
        return Ok(new PaginaRegistroCambiosResponse(total, filas.Select(Convertir).ToList()));
    }

    [HttpGet("{id:int}")]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<RegistroCambioResponse>> Obtener(int id, CancellationToken cancellationToken)
    {
        var fila = await db.RegistrosCambios.AsNoTracking()
            .Where(item => item.IdRegistroCambio == id)
            .Select(Proyectar(int.MaxValue))
            .FirstOrDefaultAsync(cancellationToken);
        return fila is null ? NotFound() : Ok(Convertir(fila));
    }

    // LIKE ignora tildes y mayúsculas; Contains se traduce a LOCATE, que distingue las tildes.
    private static string Patron(string texto) =>
        $"%{texto.Trim().Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_")}%";

    private static Expression<Func<RegistroCambio, Fila>> Proyectar(int largo) => item => new Fila(
        item.IdRegistroCambio,
        item.Usuario.NombreCompleto,
        item.Usuario.Correo,
        item.Usuario.Rol.NombreRol,
        item.TipoCambio,
        item.TituloCambio,
        item.DetalleCambio!.Substring(0, largo),
        item.DatoAnterior!.Substring(0, largo),
        item.FechaHora);

    private static RegistroCambioResponse Convertir(Fila fila) => new(
        fila.Id, fila.Nombre, fila.Correo, fila.Rol, fila.Tipo, fila.Titulo, fila.Nuevo, fila.Anterior,
        new DateTimeOffset(DateTime.SpecifyKind(fila.FechaHora, DateTimeKind.Utc)));

    private sealed record Fila(
        int Id, string Nombre, string Correo, string? Rol, string? Tipo,
        string Titulo, string? Nuevo, string? Anterior, DateTime FechaHora);
}
