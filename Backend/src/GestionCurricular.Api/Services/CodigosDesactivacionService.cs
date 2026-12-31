using System.Security.Cryptography;
using System.Text;
using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Api.Services;

/// <summary>
/// Emite y valida los códigos enviados por correo para confirmar desactivaciones.
/// El prefijo identifica el objeto y tiene la forma "tipo:id:".
/// </summary>
public sealed class CodigosDesactivacionService(
    GestionCurricularDbContext db,
    IEmailSender emailSender)
{
    private static readonly TimeSpan ValidezHabitual = TimeSpan.FromMinutes(10);
    private const int MaximoIntentos = 5;
    private const int IteracionesDerivacion = 100_000;

    public async Task SolicitarAsync(
        Usuario solicitante,
        string prefijo,
        string etiqueta,
        string nombre,
        CancellationToken cancellationToken,
        TimeSpan? validez = null)
    {
        var duracion = validez ?? ValidezHabitual;
        var idUsuario = solicitante.IdUsuario;
        var ahora = DateTime.UtcNow;
        var vencimiento = await db.TokensAutenticacion
            .Where(token => token.IdUsuario == idUsuario
                && token.TipoToken == TipoTokenAutenticacion.CodigoDesactivacion
                && token.Token.StartsWith(prefijo)
                && token.Consumido != true
                && token.Intentos < MaximoIntentos
                && token.Expiracion > ahora)
            .MaxAsync(token => (DateTime?)token.Expiracion, cancellationToken);
        if (vencimiento is not null)
        {
            throw new UsuarioServiceException(
                StatusCodes.Status429TooManyRequests,
                "Ya recibiste en tu correo un código que sigue vigente. "
                + $"Ingrésalo para continuar; vence en {DescribirDuracion(vencimiento.Value - ahora)}.");
        }

        var anteriores = await db.TokensAutenticacion
            .Where(token => token.IdUsuario == idUsuario
                && token.TipoToken == TipoTokenAutenticacion.CodigoDesactivacion
                && token.Token.StartsWith(prefijo)
                && token.Consumido != true)
            .ToListAsync(cancellationToken);
        foreach (var anterior in anteriores)
        {
            anterior.Consumido = true;
        }

        var codigo = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        var tokenDesactivacion = Proteger(prefijo, codigo);
        db.TokensAutenticacion.Add(new TokenAutenticacion
        {
            IdUsuario = idUsuario,
            Token = tokenDesactivacion,
            TipoToken = TipoTokenAutenticacion.CodigoDesactivacion,
            Expiracion = DateTime.UtcNow.Add(duracion),
            Consumido = false,
            Intentos = 0
        });
        await db.SaveChangesAsync(cancellationToken);

        try
        {
            await emailSender.EnviarCodigoDesactivacionAsync(
                solicitante.Correo,
                solicitante.NombreCompleto,
                codigo,
                etiqueta,
                nombre,
                DescribirDuracion(duracion),
                cancellationToken);
        }
        catch
        {
            // Si el correo no salió (error o solicitud cancelada), el código no debe quedar vigente.
            await db.TokensAutenticacion
                .Where(token => token.Token == tokenDesactivacion)
                .ExecuteUpdateAsync(
                    setters => setters.SetProperty(token => token.Consumido, true),
                    CancellationToken.None);
            throw;
        }
    }

    /// <summary>
    /// Consume el código dentro de la transacción actual. Si el código es incorrecto,
    /// confirma esa transacción para conservar el intento fallido y lanza la excepción.
    /// </summary>
    public async Task ConsumirAsync(
        int idUsuario,
        string prefijo,
        string codigo,
        CancellationToken cancellationToken)
    {
        var transaction = db.Database.CurrentTransaction
            ?? throw new InvalidOperationException("Consumir un código requiere una transacción abierta.");
        var ahora = DateTime.UtcNow;
        var token = await db.TokensAutenticacion.AsNoTracking()
            .Where(item => item.IdUsuario == idUsuario
                && item.TipoToken == TipoTokenAutenticacion.CodigoDesactivacion
                && item.Token.StartsWith(prefijo)
                && item.Consumido != true
                && item.Intentos < MaximoIntentos
                && item.Expiracion > ahora)
            .OrderByDescending(item => item.IdToken)
            .FirstOrDefaultAsync(cancellationToken);
        if (token is null)
        {
            throw new UsuarioServiceException(
                StatusCodes.Status400BadRequest,
                "El código no existe, venció o ya fue utilizado. Solicita uno nuevo.");
        }

        if (!CodigoValido(token.Token, codigo))
        {
            var intentosActualizados = await db.TokensAutenticacion
                .Where(item => item.IdToken == token.IdToken
                    && item.Consumido != true
                    && item.Intentos < MaximoIntentos)
                .ExecuteUpdateAsync(
                    setters => setters.SetProperty(
                        item => item.Intentos,
                        item => item.Intentos + 1),
                    cancellationToken);
            if (intentosActualizados == 1 && token.Intentos + 1 >= MaximoIntentos)
            {
                await db.TokensAutenticacion
                    .Where(item => item.IdToken == token.IdToken)
                    .ExecuteUpdateAsync(
                        setters => setters.SetProperty(item => item.Consumido, true),
                        cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);
            throw new UsuarioServiceException(
                StatusCodes.Status400BadRequest,
                intentosActualizados == 1 && token.Intentos + 1 >= MaximoIntentos
                    ? "Se agotaron los intentos. Solicita un nuevo código."
                    : "El código ingresado no es válido.");
        }

        var consumido = await db.TokensAutenticacion
            .Where(item => item.IdToken == token.IdToken
                && item.Consumido != true
                && item.Intentos < MaximoIntentos
                && item.Expiracion > ahora)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(item => item.Consumido, true),
                cancellationToken);
        if (consumido != 1)
        {
            throw new UsuarioServiceException(
                StatusCodes.Status400BadRequest,
                "El código ya fue utilizado o venció. Solicita uno nuevo.");
        }
    }

    /// <summary>Tras cambiar el estado del objeto, ningún código anterior sigue siendo válido.</summary>
    public Task<int> InvalidarAsync(string prefijo, CancellationToken cancellationToken) =>
        db.TokensAutenticacion
            .Where(token => token.TipoToken == TipoTokenAutenticacion.CodigoDesactivacion
                && token.Token.StartsWith(prefijo)
                && token.Consumido != true)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(token => token.Consumido, true),
                cancellationToken);

    public static string DescribirDuracion(TimeSpan duracion)
    {
        var minutos = Math.Max(1, (int)Math.Ceiling(duracion.TotalMinutes));
        var (horas, resto) = (minutos / 60, minutos % 60);
        var textoHoras = horas == 1 ? "1 hora" : $"{horas} horas";
        var textoMinutos = resto == 1 ? "1 minuto" : $"{resto} minutos";
        if (horas == 0) return textoMinutos;
        return resto == 0 ? textoHoras : $"{textoHoras} y {textoMinutos}";
    }

    /// <summary>Forma en que se guarda un código: "tipo:id:sal:hash".</summary>
    internal static string Proteger(string prefijo, string codigo)
    {
        var sal = RandomNumberGenerator.GetBytes(16);
        return $"{prefijo}{Convert.ToHexString(sal)}:{Convert.ToHexString(DerivarCodigo(codigo, sal))}";
    }

    private static byte[] DerivarCodigo(string codigo, byte[] sal) =>
        Rfc2898DeriveBytes.Pbkdf2(
            Encoding.UTF8.GetBytes(codigo),
            sal,
            IteracionesDerivacion,
            HashAlgorithmName.SHA256,
            32);

    internal static bool CodigoValido(string token, string codigo)
    {
        var partes = token.Split(':');
        if (partes.Length != 4) return false;

        byte[] sal;
        byte[] hashEsperado;
        try
        {
            sal = Convert.FromHexString(partes[2]);
            hashEsperado = Convert.FromHexString(partes[3]);
        }
        catch (FormatException)
        {
            return false;
        }

        if (sal.Length != 16 || hashEsperado.Length != 32) return false;

        return CryptographicOperations.FixedTimeEquals(
            DerivarCodigo(codigo, sal),
            hashEsperado);
    }
}
