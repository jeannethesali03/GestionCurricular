using System.Security.Claims;
using GestionCurricular.Api.Contracts;
using GestionCurricular.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace GestionCurricular.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/asignaciones")]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
public sealed class AsignacionesController(AsignacionesService asignaciones) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<AsignacionResponse>>> Listar(
        CancellationToken cancellationToken) =>
        Ok(await asignaciones.ListarAsync(IdActor, cancellationToken));

    [HttpGet("opciones")]
    public async Task<ActionResult<AsignacionesOpcionesResponse>> ObtenerOpciones(
        CancellationToken cancellationToken) =>
        Ok(await asignaciones.ObtenerOpcionesAsync(IdActor, cancellationToken));

    [HttpPost]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<CrearAsignacionesResponse>> Crear(
        CrearAsignacionesRequest request,
        CancellationToken cancellationToken) =>
        Ok(await asignaciones.CrearAsync(IdActor, request, cancellationToken));

    [HttpPost("{tipo}/{id:int}/codigo-desactivacion")]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SolicitarCodigo(
        string tipo,
        int id,
        CancellationToken cancellationToken)
    {
        await asignaciones.SolicitarCodigoAsync(IdActor, tipo, id, cancellationToken);
        return Accepted();
    }

    [HttpDelete("{tipo}/{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Desactivar(
        string tipo,
        int id,
        ConfirmarDesactivacionAsignacionRequest request,
        CancellationToken cancellationToken)
    {
        await asignaciones.DesactivarAsync(IdActor, tipo, id, request.Codigo, cancellationToken);
        return NoContent();
    }

    [HttpPut("{tipo}/{id:int}/activar")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Activar(
        string tipo,
        int id,
        CancellationToken cancellationToken)
    {
        await asignaciones.ActivarAsync(IdActor, tipo, id, cancellationToken);
        return NoContent();
    }

    private int IdActor =>
        int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var idUsuario)
            ? idUsuario
            : throw new UsuarioServiceException(
                StatusCodes.Status401Unauthorized,
                "La sesión no tiene un usuario válido.");
}
