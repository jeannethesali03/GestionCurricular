using System.Security.Claims;
using GestionCurricular.Api.Services;
using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Api.Seguridad;

public static class SesionActual
{
    public static int IdUsuario(this ClaimsPrincipal sesion) =>
        int.TryParse(sesion.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? id
            : throw new UsuarioServiceException(
                StatusCodes.Status401Unauthorized,
                "La sesión no tiene un usuario válido.");

    /// <summary>
    /// Cuenta activa de la sesión, con su rol vigente en la base: la sesión conserva el rol que
    /// tenía al entrar, así que no refleja un cambio de rol ni una desactivación.
    /// </summary>
    public static async Task<Usuario?> ObtenerActorAsync(
        this GestionCurricularDbContext db,
        ClaimsPrincipal sesion,
        CancellationToken cancellationToken) =>
        int.TryParse(sesion.FindFirstValue(ClaimTypes.NameIdentifier), out var id)
            ? await db.Usuarios.AsNoTracking()
                .Include(item => item.Rol)
                .FirstOrDefaultAsync(
                    item => item.IdUsuario == id && item.EstadoCuenta == EstadoCuenta.Activo,
                    cancellationToken)
            : null;
}

/// <summary>Rechaza a quien no sea un superusuario activo. Se usa junto con [Authorize].</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class SoloSuperUsuarioAttribute : Attribute, IAsyncAuthorizationFilter
{
    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        var db = context.HttpContext.RequestServices.GetRequiredService<GestionCurricularDbContext>();
        var actor = await db.ObtenerActorAsync(context.HttpContext.User, context.HttpContext.RequestAborted);
        if (!ReglasAsignacion.EsSuperUsuario(actor?.Rol.NombreRol)) context.Result = new ForbidResult();
    }
}
