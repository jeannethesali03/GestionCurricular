using GestionCurricular.Api.Contracts;
using GestionCurricular.Api.Seguridad;
using GestionCurricular.Api.Services;
using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/usuarios")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
public sealed class UsuariosController(
    IUsuariosService usuarios,
    GestionCurricularDbContext db) : ControllerBase
{
    [HttpGet("catalogos")]
    [ProducesResponseType(typeof(CatalogosUsuarioResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<CatalogosUsuarioResponse>> ObtenerCatalogos(
        CancellationToken cancellationToken)
    {
        await ExigirGestorAsync(cancellationToken);
        return Ok(await usuarios.ObtenerCatalogosAsync(cancellationToken));
    }

    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<UsuarioResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<UsuarioResponse>>> ObtenerTodos(
        [FromQuery] bool incluirInactivos = false,
        CancellationToken cancellationToken = default)
    {
        var actor = await ExigirGestorAsync(cancellationToken);
        var cuentas = await usuarios.ObtenerTodosAsync(incluirInactivos, cancellationToken);
        return Ok(cuentas.Where(cuenta => PuedeAdministrar(actor, cuenta.NombreRol, cuenta.IdFacultad)).ToList());
    }

    [HttpGet("{id:int}/detalles")]
    [ProducesResponseType(typeof(DetalleUsuarioResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DetalleUsuarioResponse>> ObtenerDetalles(
        int id,
        CancellationToken cancellationToken)
    {
        var actor = await ExigirAccesoAsync(id, permitirTitular: true, cancellationToken);
        // El registro de cambios es exclusivo del superusuario.
        var detalle = await usuarios.ObtenerDetallesAsync(
            id, ReglasAsignacion.EsSuperUsuario(actor.Rol.NombreRol), cancellationToken);
        return detalle is null ? NotFound() : Ok(detalle);
    }

    [HttpGet("{id:int}")]
    [ProducesResponseType(typeof(UsuarioResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UsuarioResponse>> ObtenerPorId(
        int id,
        CancellationToken cancellationToken)
    {
        await ExigirAccesoAsync(id, permitirTitular: true, cancellationToken);
        var usuario = await usuarios.ObtenerPorIdAsync(id, cancellationToken);
        return usuario is null ? NotFound() : Ok(usuario);
    }

    [HttpPost]
    [ProducesResponseType(typeof(UsuarioResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<UsuarioResponse>> Crear(
        CrearUsuarioRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await ExigirGestorAsync(cancellationToken);
        await ExigirDestinoPermitidoAsync(actor, request.IdRol, request.IdFacultad, cancellationToken);
        var usuario = await usuarios.CrearAsync(request, cancellationToken);
        return CreatedAtAction(
            nameof(ObtenerPorId),
            new { id = usuario.IdUsuario },
            usuario);
    }

    [HttpPut("{id:int}")]
    [ProducesResponseType(typeof(UsuarioResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<UsuarioResponse>> Actualizar(
        int id,
        ActualizarUsuarioRequest request,
        CancellationToken cancellationToken)
    {
        var actor = await ExigirAccesoAsync(id, permitirTitular: false, cancellationToken);
        await ExigirDestinoPermitidoAsync(actor, request.IdRol, request.IdFacultad, cancellationToken);
        var usuario = await usuarios.ActualizarAsync(id, request, cancellationToken);
        return usuario is null ? NotFound() : Ok(usuario);
    }

    [HttpDelete("{id:int}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Desactivar(
        int id,
        CancellationToken cancellationToken)
    {
        await ExigirAccesoAsync(id, permitirTitular: false, cancellationToken);
        return await usuarios.CambiarEstadoAsync(id, false, cancellationToken)
            ? NoContent()
            : NotFound();
    }

    /// <summary>Envía un enlace de activación de un solo uso a una cuenta inactiva.</summary>
    [HttpPut("{id:int}/activar")]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> SolicitarActivacion(
        int id,
        CancellationToken cancellationToken)
    {
        await ExigirAccesoAsync(id, permitirTitular: false, cancellationToken);
        return await usuarios.CambiarEstadoAsync(id, true, cancellationToken)
            ? Accepted()
            : NotFound();
    }

    /// <summary>Envía al usuario un enlace de un solo uso para elegir una contraseña nueva.</summary>
    [HttpPost("{id:int}/restablecer-contrasena")]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> SolicitarRestablecimientoContrasena(
        int id,
        CancellationToken cancellationToken)
    {
        await ExigirAccesoAsync(id, permitirTitular: false, cancellationToken);
        await usuarios.SolicitarRestablecimientoContrasenaAsync(id, cancellationToken);
        return Accepted();
    }

    [HttpPut("{id:int}/perfil")]
    [ProducesResponseType(typeof(UsuarioResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UsuarioResponse>> ActualizarPerfil(
        int id,
        ActualizarPerfilUsuarioRequest request,
        CancellationToken cancellationToken)
    {
        await ExigirTitularAsync(id, cancellationToken);
        var usuario = await usuarios.ActualizarPerfilAsync(id, request, cancellationToken);
        return usuario is null ? NotFound() : Ok(usuario);
    }

    [HttpPut("{id:int}/contrasena")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> CambiarContrasena(
        int id,
        CambiarContrasenaUsuarioRequest request,
        CancellationToken cancellationToken)
    {
        await ExigirTitularAsync(id, cancellationToken);
        return await usuarios.CambiarContrasenaAsync(id, request, cancellationToken)
            ? NoContent()
            : NotFound();
    }

    private async Task<Usuario> ObtenerActorAsync(CancellationToken cancellationToken) =>
        await db.ObtenerActorAsync(User, cancellationToken)
        ?? throw new UsuarioServiceException(
            StatusCodes.Status401Unauthorized,
            "La sesión no corresponde a una cuenta activa.");

    private async Task<Usuario> ExigirGestorAsync(CancellationToken cancellationToken)
    {
        var actor = await ObtenerActorAsync(cancellationToken);
        return ReglasAsignacion.EsSuperUsuario(actor.Rol.NombreRol)
            || ReglasAsignacion.EsAdministrador(actor.Rol.NombreRol)
                ? actor
                : throw SinPermiso("No tienes permiso para gestionar usuarios.");
    }

    // Una cuenta fuera del alcance se responde igual que una inexistente.
    private async Task<Usuario> ExigirAccesoAsync(
        int id,
        bool permitirTitular,
        CancellationToken cancellationToken)
    {
        var actor = await ObtenerActorAsync(cancellationToken);
        if (permitirTitular && actor.IdUsuario == id) return actor;
        actor = await ExigirGestorAsync(cancellationToken);
        var cuenta = await db.Usuarios.AsNoTracking()
            .Where(item => item.IdUsuario == id)
            .Select(item => new { item.Rol.NombreRol, item.IdFacultad })
            .FirstOrDefaultAsync(cancellationToken);
        return cuenta is not null && PuedeAdministrar(actor, cuenta.NombreRol, cuenta.IdFacultad)
            ? actor
            : throw new UsuarioServiceException(StatusCodes.Status404NotFound, "No se encontró el usuario.");
    }

    // Impide crear una cuenta, o convertir una existente, en algo que el actor no podría administrar.
    private async Task ExigirDestinoPermitidoAsync(
        Usuario actor,
        int idRol,
        int? idFacultad,
        CancellationToken cancellationToken)
    {
        var rol = await db.Roles.AsNoTracking()
            .Where(item => item.IdRol == idRol)
            .Select(item => item.NombreRol)
            .FirstOrDefaultAsync(cancellationToken);
        if (!PuedeAdministrar(actor, rol, idFacultad))
            throw SinPermiso("Solo puedes asignar el rol de usuario estándar dentro de tu facultad.");
    }

    private async Task ExigirTitularAsync(int id, CancellationToken cancellationToken)
    {
        if ((await ObtenerActorAsync(cancellationToken)).IdUsuario != id)
            throw SinPermiso("Solo el titular puede modificar estos datos.");
    }

    private static bool PuedeAdministrar(Usuario actor, string? rol, int? idFacultad) =>
        ReglasAsignacion.PuedeAdministrarCuenta(actor.Rol.NombreRol, actor.IdFacultad, rol, idFacultad);

    private static UsuarioServiceException SinPermiso(string mensaje) =>
        new(StatusCodes.Status403Forbidden, mensaje);
}
