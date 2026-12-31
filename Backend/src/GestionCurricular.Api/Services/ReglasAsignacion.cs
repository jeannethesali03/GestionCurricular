namespace GestionCurricular.Api.Services;

/// <summary>Quién puede asignar a quién.</summary>
public static class ReglasAsignacion
{
    public static bool EsSuperUsuario(string? rol) => EsRol(rol, "SUPER_USUARIO");

    public static bool EsAdministrador(string? rol) => EsRol(rol, "ADMINISTRADOR");

    public static bool EsUsuarioEstandar(string? rol) =>
        EsRol(rol, "USUARIO") || EsRol(rol, "USUARIO_ESTANDAR");

    /// <summary>
    /// El superusuario asigna a administradores y usuarios estándar de cualquier facultad.
    /// El administrador, solo a usuarios estándar de la suya. Nadie asigna a un superusuario.
    /// </summary>
    public static bool PuedeGestionar(
        string? rolActor,
        int? facultadActor,
        string? rolDestino,
        int? facultadDestino)
    {
        if (facultadDestino is null) return false;
        if (EsSuperUsuario(rolActor))
            return EsAdministrador(rolDestino) || EsUsuarioEstandar(rolDestino);
        return EsAdministrador(rolActor)
            && EsUsuarioEstandar(rolDestino)
            && facultadActor == facultadDestino;
    }

    /// <summary>
    /// El superusuario administra cualquier cuenta. El administrador, solo las de usuarios
    /// estándar de su facultad: ni otros administradores ni superusuarios.
    /// </summary>
    public static bool PuedeAdministrarCuenta(
        string? rolActor,
        int? facultadActor,
        string? rolDestino,
        int? facultadDestino) =>
        EsSuperUsuario(rolActor)
        || PuedeGestionar(rolActor, facultadActor, rolDestino, facultadDestino);

    private static bool EsRol(string? rol, string esperado) =>
        string.Equals(rol, esperado, StringComparison.OrdinalIgnoreCase);
}
