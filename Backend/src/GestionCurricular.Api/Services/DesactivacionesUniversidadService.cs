using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Api.Services;

public sealed class DesactivacionesUniversidadService(
    GestionCurricularDbContext db,
    CodigosDesactivacionService codigos) : IDesactivacionesUniversidadService
{
    private static readonly TimeSpan ValidezCodigoPlan = TimeSpan.FromHours(24);

    public async Task SolicitarCodigoAsync(
        string tipoEntidad,
        int idEntidad,
        int idUsuario,
        CancellationToken cancellationToken)
    {
        ValidarTipo(tipoEntidad);
        var usuario = await ObtenerSolicitanteAutorizadoAsync(idUsuario, cancellationToken);
        await ValidarPadreActivoAsync(tipoEntidad, idEntidad, cancellationToken);
        var nombreEntidad = await ObtenerNombreActivoAsync(tipoEntidad, idEntidad, cancellationToken);
        if (nombreEntidad is null)
        {
            throw new UsuarioServiceException(
                StatusCodes.Status404NotFound,
                "La entidad no existe o ya está desactivada.");
        }

        await codigos.SolicitarAsync(
            usuario,
            $"{tipoEntidad}:{idEntidad}:",
            EtiquetaEntidad(tipoEntidad),
            nombreEntidad,
            cancellationToken,
            tipoEntidad == "plan" ? ValidezCodigoPlan : null);
    }

    public async Task DesactivarAsync(
        string tipoEntidad,
        int idEntidad,
        int idUsuario,
        string codigo,
        CancellationToken cancellationToken)
    {
        ValidarTipo(tipoEntidad);
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await ObtenerSolicitanteAutorizadoAsync(idUsuario, cancellationToken);
        await ValidarPadreActivoAsync(tipoEntidad, idEntidad, cancellationToken);

        var prefijo = $"{tipoEntidad}:{idEntidad}:";
        await codigos.ConsumirAsync(idUsuario, prefijo, codigo, cancellationToken);

        await DesactivarJerarquiaAsync(tipoEntidad, idEntidad, cancellationToken);
        await codigos.InvalidarAsync(prefijo, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    public async Task ActivarAsync(
        string tipoEntidad,
        int idEntidad,
        int idUsuario,
        CancellationToken cancellationToken)
    {
        ValidarTipo(tipoEntidad);
        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        await ObtenerSolicitanteAutorizadoAsync(idUsuario, cancellationToken);
        await ValidarPadreActivoAsync(tipoEntidad, idEntidad, cancellationToken);

        switch (tipoEntidad)
        {
            case "sede":
            {
                var sede = await db.Sedes.FindAsync([idEntidad], cancellationToken);
                if (sede is null) throw EntidadNoEncontrada(tipoEntidad);
                sede.EstadoRegistro = EstadoRegistro.Activo;
                break;
            }
            case "facultad":
            {
                var facultad = await db.Facultades.FindAsync([idEntidad], cancellationToken);
                if (facultad is null) throw EntidadNoEncontrada(tipoEntidad);
                facultad.EstadoRegistro = EstadoRegistro.Activo;
                break;
            }
            case "carrera":
            {
                var carrera = await db.Carreras.FindAsync([idEntidad], cancellationToken);
                if (carrera is null) throw EntidadNoEncontrada(tipoEntidad);
                carrera.EstadoRegistro = EstadoRegistro.Activo;
                break;
            }
            case "asignatura":
            {
                var asignatura = await db.Asignaturas.FindAsync([idEntidad], cancellationToken);
                if (asignatura is null) throw EntidadNoEncontrada(tipoEntidad);

                var tieneCarreras = await db.AsignaturasCarrera
                    .AnyAsync(relacion => relacion.IdAsignatura == idEntidad, cancellationToken);
                if (!tieneCarreras
                    && asignatura.IdFacultad.HasValue
                    && !await db.Facultades.AnyAsync(
                        facultad => facultad.IdFacultad == asignatura.IdFacultad.Value
                            && facultad.EstadoRegistro == EstadoRegistro.Activo
                            && facultad.Sede.EstadoRegistro == EstadoRegistro.Activo,
                        cancellationToken))
                {
                    throw new UsuarioServiceException(
                        StatusCodes.Status409Conflict,
                        "No se puede activar una asignatura mientras su facultad esté inactiva.");
                }
                if (tieneCarreras
                    && !await db.AsignaturasCarrera.AnyAsync(
                        relacion => relacion.IdAsignatura == idEntidad
                            && relacion.Carrera.EstadoRegistro == EstadoRegistro.Activo
                            && relacion.Carrera.Facultad.EstadoRegistro == EstadoRegistro.Activo
                            && relacion.Carrera.Facultad.Sede.EstadoRegistro == EstadoRegistro.Activo,
                        cancellationToken))
                {
                    throw new UsuarioServiceException(
                        StatusCodes.Status409Conflict,
                        "No se puede activar una asignatura hasta que al menos una carrera relacionada esté activa.");
                }

                asignatura.EstadoAsignatura = EstadoAsignatura.Activo;
                break;
            }
            case "plan":
            {
                var plan = await db.PlanesEstudio.FindAsync([idEntidad], cancellationToken);
                if (plan is null) throw EntidadNoEncontrada(tipoEntidad);
                // Un plan activo conserva su estado; el reactivado vuelve a revisarse desde borrador.
                if (plan.EstadoPlan == EstadoPlanEstudio.Desactivado)
                    plan.EstadoPlan = EstadoPlanEstudio.Borrador;
                break;
            }
        }

        await codigos.InvalidarAsync($"{tipoEntidad}:{idEntidad}:", cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    private async Task DesactivarJerarquiaAsync(
        string tipoEntidad,
        int idEntidad,
        CancellationToken cancellationToken)
    {
        var facultadIds = Array.Empty<int>();
        var carreraIds = Array.Empty<int>();
        switch (tipoEntidad)
        {
            case "sede":
            {
                var sede = await db.Sedes.FindAsync([idEntidad], cancellationToken);
                if (sede is null) throw EntidadNoEncontrada(tipoEntidad);
                if (sede.EstadoRegistro != EstadoRegistro.Activo) throw EntidadYaInactiva(tipoEntidad);

                facultadIds = await db.Facultades
                    .Where(item => item.IdSede == idEntidad)
                    .Select(item => item.IdFacultad)
                    .ToArrayAsync(cancellationToken);
                var facultades = await db.Facultades
                    .Where(item => facultadIds.Contains(item.IdFacultad)
                        && item.EstadoRegistro == EstadoRegistro.Activo)
                    .ToListAsync(cancellationToken);
                foreach (var facultad in facultades)
                {
                    facultad.EstadoRegistro = EstadoRegistro.Inactivo;
                }

                carreraIds = await db.Carreras
                    .Where(item => facultadIds.Contains(item.IdFacultad))
                    .Select(item => item.IdCarrera)
                    .ToArrayAsync(cancellationToken);
                await DesactivarCarrerasAsync(carreraIds, cancellationToken);
                await DesactivarAsignaturasDeFacultadesAsync(facultadIds, cancellationToken);
                await DesactivarUsuariosAsync(facultadIds, cancellationToken);
                sede.EstadoRegistro = EstadoRegistro.Inactivo;
                break;
            }
            case "facultad":
            {
                var facultad = await db.Facultades.FindAsync([idEntidad], cancellationToken);
                if (facultad is null) throw EntidadNoEncontrada(tipoEntidad);
                if (facultad.EstadoRegistro != EstadoRegistro.Activo) throw EntidadYaInactiva(tipoEntidad);

                carreraIds = await db.Carreras
                    .Where(item => item.IdFacultad == idEntidad)
                    .Select(item => item.IdCarrera)
                    .ToArrayAsync(cancellationToken);
                await DesactivarCarrerasAsync(carreraIds, cancellationToken);
                await DesactivarAsignaturasDeFacultadesAsync([idEntidad], cancellationToken);
                await DesactivarUsuariosAsync([idEntidad], cancellationToken);
                facultad.EstadoRegistro = EstadoRegistro.Inactivo;
                break;
            }
            case "carrera":
            {
                var carrera = await db.Carreras.FindAsync([idEntidad], cancellationToken);
                if (carrera is null) throw EntidadNoEncontrada(tipoEntidad);
                if (carrera.EstadoRegistro != EstadoRegistro.Activo) throw EntidadYaInactiva(tipoEntidad);
                carreraIds = [idEntidad];
                await DesactivarCarrerasAsync(carreraIds, cancellationToken);
                carrera.EstadoRegistro = EstadoRegistro.Inactivo;
                break;
            }
            case "asignatura":
            {
                var asignatura = await db.Asignaturas.FindAsync([idEntidad], cancellationToken);
                if (asignatura is null) throw EntidadNoEncontrada(tipoEntidad);
                if (asignatura.EstadoAsignatura != EstadoAsignatura.Activo)
                    throw EntidadYaInactiva(tipoEntidad);
                asignatura.EstadoAsignatura = EstadoAsignatura.Inactivo;
                break;
            }
            case "plan":
            {
                var plan = await db.PlanesEstudio.FindAsync([idEntidad], cancellationToken);
                if (plan is null) throw EntidadNoEncontrada(tipoEntidad);
                if (plan.EstadoPlan == EstadoPlanEstudio.Desactivado) throw EntidadYaInactiva(tipoEntidad);
                plan.EstadoPlan = EstadoPlanEstudio.Desactivado;
                break;
            }
        }
    }

    private async Task DesactivarCarrerasAsync(
        int[] carreraIds,
        CancellationToken cancellationToken)
    {
        if (carreraIds.Length == 0) return;

        var carreras = await db.Carreras
            .Where(item => carreraIds.Contains(item.IdCarrera))
            .ToListAsync(cancellationToken);
        foreach (var carrera in carreras)
        {
            carrera.EstadoRegistro = EstadoRegistro.Inactivo;
        }

        var planes = await db.PlanesEstudio
            .Where(item => carreraIds.Contains(item.IdCarrera)
                && item.EstadoPlan != EstadoPlanEstudio.Desactivado)
            .ToListAsync(cancellationToken);
        foreach (var plan in planes)
        {
            plan.EstadoPlan = EstadoPlanEstudio.Desactivado;
        }

        var asignaturaIds = await db.AsignaturasCarrera
            .Where(relacion => carreraIds.Contains(relacion.IdCarrera))
            .Select(relacion => relacion.IdAsignatura)
            .Distinct()
            .ToArrayAsync(cancellationToken);
        if (asignaturaIds.Length == 0) return;

        var asignaturas = await db.Asignaturas
            .Where(item => asignaturaIds.Contains(item.IdAsignatura)
                && item.EstadoAsignatura == EstadoAsignatura.Activo)
            .ToListAsync(cancellationToken);
        foreach (var asignatura in asignaturas)
        {
            asignatura.EstadoAsignatura = EstadoAsignatura.Inactivo;
        }
    }

    private async Task DesactivarAsignaturasDeFacultadesAsync(
        int[] idFacultades,
        CancellationToken cancellationToken)
    {
        var asignaturas = await db.Asignaturas
            .Where(item => item.IdFacultad.HasValue
                && idFacultades.Contains(item.IdFacultad.Value)
                && item.EstadoAsignatura == EstadoAsignatura.Activo)
            .ToListAsync(cancellationToken);
        foreach (var asignatura in asignaturas)
        {
            asignatura.EstadoAsignatura = EstadoAsignatura.Inactivo;
        }
    }

    private async Task DesactivarUsuariosAsync(
        int[] idFacultades,
        CancellationToken cancellationToken)
    {
        if (idFacultades.Length == 0) return;

        var idUsuarios = await db.Usuarios
            .Where(usuario => usuario.IdFacultad.HasValue
                && idFacultades.Contains(usuario.IdFacultad.Value))
            .Select(usuario => usuario.IdUsuario)
            .ToArrayAsync(cancellationToken);
        if (idUsuarios.Length == 0) return;

        var usuarios = await db.Usuarios
            .Where(usuario => idUsuarios.Contains(usuario.IdUsuario)
                && usuario.EstadoCuenta == EstadoCuenta.Activo)
            .ToListAsync(cancellationToken);
        foreach (var usuario in usuarios)
        {
            usuario.EstadoCuenta = EstadoCuenta.Inactivo;
        }

        await db.TokensAutenticacion
            .Where(token => idUsuarios.Contains(token.IdUsuario) && token.Consumido != true)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(token => token.Consumido, true),
                cancellationToken);
    }

    private async Task<Usuario> ObtenerSolicitanteAutorizadoAsync(
        int idUsuario,
        CancellationToken cancellationToken)
    {
        var usuario = await db.Usuarios.AsNoTracking()
            .Include(item => item.Rol)
            .FirstOrDefaultAsync(item => item.IdUsuario == idUsuario, cancellationToken);
        if (usuario is null
            || usuario.EstadoCuenta != EstadoCuenta.Activo
            || !string.Equals(usuario.Rol.NombreRol, "SUPER_USUARIO", StringComparison.OrdinalIgnoreCase))
        {
            throw new UsuarioServiceException(
                StatusCodes.Status403Forbidden,
                "Solo un superusuario activo puede confirmar esta operación.");
        }

        return usuario;
    }

    private async Task ValidarPadreActivoAsync(
        string tipoEntidad,
        int idEntidad,
        CancellationToken cancellationToken)
    {
        var padreActivo = tipoEntidad switch
        {
            "facultad" => await db.Facultades.AnyAsync(item =>
                item.IdFacultad == idEntidad
                && item.Sede.EstadoRegistro == EstadoRegistro.Activo,
                cancellationToken),
            "asignatura" => true,
            "carrera" => await db.Carreras.AnyAsync(item =>
                item.IdCarrera == idEntidad
                && item.Facultad.EstadoRegistro == EstadoRegistro.Activo
                && item.Facultad.Sede.EstadoRegistro == EstadoRegistro.Activo,
                cancellationToken),
            "plan" => !await db.PlanesEstudio.AnyAsync(item =>
                item.IdPlan == idEntidad
                && (item.Carrera.EstadoRegistro != EstadoRegistro.Activo
                    || item.Carrera.Facultad.EstadoRegistro != EstadoRegistro.Activo
                    || item.Carrera.Facultad.Sede.EstadoRegistro != EstadoRegistro.Activo),
                cancellationToken),
            _ => true
        };

        if (!padreActivo && tipoEntidad == "plan")
        {
            throw new UsuarioServiceException(
                StatusCodes.Status409Conflict,
                "No se puede modificar el plan porque su carrera, facultad o sede está inactiva.");
        }
        if (!padreActivo)
        {
            throw new UsuarioServiceException(
                StatusCodes.Status409Conflict,
                $"No se puede modificar la {EtiquetaEntidad(tipoEntidad)} porque su entidad superior está inactiva.");
        }
    }

    private async Task<string?> ObtenerNombreActivoAsync(
        string tipoEntidad,
        int idEntidad,
        CancellationToken cancellationToken) =>
        tipoEntidad switch
        {
            "sede" => await db.Sedes.Where(item =>
                    item.IdSede == idEntidad && item.EstadoRegistro == EstadoRegistro.Activo)
                .Select(item => item.NombreSede).FirstOrDefaultAsync(cancellationToken),
            "facultad" => await db.Facultades.Where(item =>
                    item.IdFacultad == idEntidad && item.EstadoRegistro == EstadoRegistro.Activo)
                .Select(item => item.NombreFacultad).FirstOrDefaultAsync(cancellationToken),
            "carrera" => await db.Carreras.Where(item =>
                    item.IdCarrera == idEntidad && item.EstadoRegistro == EstadoRegistro.Activo)
                .Select(item => item.NombreCarrera).FirstOrDefaultAsync(cancellationToken),
            "asignatura" => await db.Asignaturas.Where(item =>
                    item.IdAsignatura == idEntidad && item.EstadoAsignatura == EstadoAsignatura.Activo)
                .Select(item => item.NombreAsignatura).FirstOrDefaultAsync(cancellationToken),
            "plan" => await db.PlanesEstudio.Where(item =>
                    item.IdPlan == idEntidad
                    && (item.EstadoPlan == null || item.EstadoPlan != EstadoPlanEstudio.Desactivado))
                .Select(item => item.Carrera.NombreCarrera + " (" + item.CicloInicio + " a " + item.CicloFin + ")")
                .FirstOrDefaultAsync(cancellationToken),
            _ => null
        };

    private static void ValidarTipo(string tipoEntidad)
    {
        if (tipoEntidad is not ("sede" or "facultad" or "carrera" or "asignatura" or "plan"))
        {
            throw new UsuarioServiceException(
                StatusCodes.Status400BadRequest,
                "El tipo de entidad universitaria no es válido.");
        }
    }

    private static string EtiquetaEntidad(string tipoEntidad) => tipoEntidad switch
    {
        "sede" => "sede",
        "facultad" => "facultad",
        "carrera" => "carrera",
        "asignatura" => "asignatura",
        "plan" => "plan de estudio",
        _ => "entidad"
    };

    private static UsuarioServiceException EntidadNoEncontrada(string tipoEntidad) =>
        new(StatusCodes.Status404NotFound, tipoEntidad == "plan"
            ? "No se encontró el plan de estudio."
            : $"No se encontró la {EtiquetaEntidad(tipoEntidad)}.");

    private static UsuarioServiceException EntidadYaInactiva(string tipoEntidad) =>
        new(StatusCodes.Status409Conflict, tipoEntidad == "plan"
            ? "El plan de estudio ya está desactivado."
            : $"La {EtiquetaEntidad(tipoEntidad)} ya está desactivada.");
}
