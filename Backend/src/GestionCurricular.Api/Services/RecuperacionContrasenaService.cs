using System.Security.Cryptography;
using GestionCurricular.Api.Contracts;
using GestionCurricular.Api.Services.Auditoria;
using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace GestionCurricular.Api.Services;

/// <summary>
/// Recuperación de la contraseña desde el inicio de sesión: el titular
/// recibe un código en su correo y lo canjea por una autorización para elegir otra contraseña.
/// </summary>
public sealed class RecuperacionContrasenaService(
    GestionCurricularDbContext db,
    IServiceScopeFactory ambitos,
    IMemoryCache cache,
    ILogger<RecuperacionContrasenaService> logger)
{
    public const string Prefijo = "recuperacion:";
    public const int ValidezMinutos = 15;
    private const int MaximoIntentos = 5;
    private const int MaximoSolicitudesPorHora = 5;
    private static readonly TimeSpan EsperaEntreSolicitudes = TimeSpan.FromMinutes(1);

    /// <summary>
    /// Atiende la solicitud en segundo plano: así ni la respuesta ni lo que tarda revelan si el
    /// correo corresponde a una cuenta.
    /// </summary>
    public void Solicitar(SolicitarRecuperacionRequest request)
    {
        LimitarSolicitudes(request);

        // Sin el contexto de la petición, que puede haber terminado antes que esta tarea.
        using (ExecutionContext.SuppressFlow())
        {
            _ = Task.Run(async () =>
            {
                try
                {
                    await using var ambito = ambitos.CreateAsyncScope();
                    await EnviarCodigoAsync(ambito.ServiceProvider, request);
                }
                catch (Exception exception)
                {
                    logger.LogError(exception, "No se pudo atender una solicitud de recuperación de contraseña.");
                }
            });
        }
    }

    /// <summary>Canjea el código correcto por el token con el que se elige la contraseña nueva.</summary>
    public async Task<string> VerificarAsync(
        VerificarCodigoRecuperacionRequest request,
        CancellationToken cancellationToken)
    {
        var correo = request.Correo.Trim();
        var ahora = DateTime.UtcNow;
        var vigente = await db.TokensAutenticacion.AsNoTracking()
            .Where(token => token.TipoToken == TipoTokenAutenticacion.ResetPassword
                && token.Token.StartsWith(Prefijo)
                && token.Consumido != true
                && token.Intentos < MaximoIntentos
                && token.Expiracion > ahora
                && token.Usuario.Correo == correo
                && token.Usuario.EstadoCuenta == EstadoCuenta.Activo)
            .OrderByDescending(token => token.IdToken)
            .FirstOrDefaultAsync(cancellationToken);
        if (vigente is null) throw CodigoRechazado();

        // El intento se cuenta antes de comparar: varias peticiones a la vez no obtienen más de cinco.
        var contado = await db.TokensAutenticacion
            .Where(token => token.IdToken == vigente.IdToken
                && token.Token == vigente.Token
                && token.Consumido != true
                && token.Intentos < MaximoIntentos)
            .ExecuteUpdateAsync(
                cambios => cambios.SetProperty(token => token.Intentos, token => token.Intentos + 1),
                cancellationToken);
        if (contado != 1 || !CodigosDesactivacionService.CodigoValido(vigente.Token, request.Codigo))
            throw CodigoRechazado();

        // El código deja de existir al convertirse en la autorización, así que no puede reutilizarse.
        var autorizacion = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        var hash = UsuariosService.HashToken(autorizacion);
        var expiracion = DateTime.UtcNow.AddMinutes(ValidezMinutos);
        var canjeado = await db.TokensAutenticacion
            .Where(token => token.IdToken == vigente.IdToken
                && token.Token == vigente.Token
                && token.Consumido != true)
            .ExecuteUpdateAsync(
                cambios => cambios
                    .SetProperty(token => token.Token, hash)
                    .SetProperty(token => token.Expiracion, expiracion),
                cancellationToken);
        return canjeado == 1 ? autorizacion : throw CodigoRechazado();
    }

    private static async Task EnviarCodigoAsync(
        IServiceProvider servicios,
        SolicitarRecuperacionRequest request)
    {
        var db = servicios.GetRequiredService<GestionCurricularDbContext>();
        var correo = request.Correo.Trim();
        var usuario = await db.Usuarios.AsNoTracking()
            .Include(item => item.Facultad).ThenInclude(facultad => facultad!.Sede)
            .FirstOrDefaultAsync(item =>
                item.Correo == correo && item.EstadoCuenta == EstadoCuenta.Activo);
        // La base ignora tildes al comparar; aquí se exige el correo exacto, como en el límite.
        if (usuario is null
            || !string.Equals(usuario.Correo, correo, StringComparison.OrdinalIgnoreCase)
            || !TieneAcceso(usuario))
            return;

        var prefijo = $"{Prefijo}{usuario.IdUsuario}:";
        var anteriores = await db.TokensAutenticacion
            .Where(token => token.IdUsuario == usuario.IdUsuario
                && token.TipoToken == TipoTokenAutenticacion.ResetPassword
                && token.Token.StartsWith(prefijo)
                && token.Consumido != true)
            .ToListAsync();
        foreach (var anterior in anteriores) anterior.Consumido = true;

        var codigo = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        var token = new TokenAutenticacion
        {
            IdUsuario = usuario.IdUsuario,
            Token = CodigosDesactivacionService.Proteger(prefijo, codigo),
            TipoToken = TipoTokenAutenticacion.ResetPassword,
            Expiracion = DateTime.UtcNow.AddMinutes(ValidezMinutos),
            Consumido = false
        };
        db.TokensAutenticacion.Add(token);
        servicios.GetRequiredService<RegistradorCambios>().RegistrarEnNombreDe(usuario.IdUsuario);
        await db.SaveChangesAsync();

        await servicios.GetRequiredService<IEmailSender>().EnviarCodigoRecuperacionAsync(
            usuario.Correo,
            usuario.NombreCompleto,
            codigo,
            ValidezMinutos,
            CancellationToken.None);
    }

    // Igual que al iniciar sesión: con la facultad o la sede inactivas no hay acceso.
    private static bool TieneAcceso(Usuario usuario) =>
        usuario.IdFacultad is null
        || (usuario.Facultad?.EstadoRegistro == EstadoRegistro.Activo
            && usuario.Facultad.Sede?.EstadoRegistro == EstadoRegistro.Activo);

    // Se aplica a cualquier correo, exista o no la cuenta, para no revelar cuáles existen.
    private void LimitarSolicitudes(SolicitarRecuperacionRequest request)
    {
        var correo = request.Correo.Trim().ToLowerInvariant();
        var solicitudes = cache.GetOrCreate($"{Prefijo}{UsuariosService.HashToken(correo)}", entrada =>
        {
            entrada.SlidingExpiration = TimeSpan.FromHours(1);
            return new Queue<DateTime>();
        })!;
        lock (solicitudes)
        {
            var ahora = DateTime.UtcNow;
            while (solicitudes.TryPeek(out var primera) && primera <= ahora.AddHours(-1))
                solicitudes.Dequeue();
            if (solicitudes.Count > 0 && solicitudes.Last() > ahora - EsperaEntreSolicitudes)
                throw Limite("Espera un minuto antes de pedir otro código.");
            if (solicitudes.Count >= MaximoSolicitudesPorHora)
                throw Limite("Pediste demasiados códigos. Inténtalo de nuevo en una hora.");
            solicitudes.Enqueue(ahora);
        }
    }

    private static UsuarioServiceException Limite(string mensaje) =>
        new(StatusCodes.Status429TooManyRequests, mensaje);

    // Un único mensaje para no revelar si existe una cuenta con ese correo.
    private static UsuarioServiceException CodigoRechazado() =>
        new(StatusCodes.Status400BadRequest,
            $"El código no es correcto, ya venció o superó los {MaximoIntentos} intentos.");
}
