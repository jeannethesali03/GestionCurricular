namespace GestionCurricular.Api.Services;

public interface IEmailSender
{
    Task EnviarInvitacionAsync(
        string correo,
        string nombre,
        string token,
        CancellationToken cancellationToken);

    Task EnviarRestablecimientoContrasenaAsync(
        string correo,
        string nombre,
        string token,
        CancellationToken cancellationToken);

    Task EnviarCodigoRecuperacionAsync(
        string correo,
        string nombre,
        string codigo,
        int minutosValidez,
        CancellationToken cancellationToken);

    Task EnviarCodigoDesactivacionAsync(
        string correo,
        string nombre,
        string codigo,
        string tipoEntidad,
        string nombreEntidad,
        string duracion,
        CancellationToken cancellationToken);
}
