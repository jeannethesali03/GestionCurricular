using System.ComponentModel.DataAnnotations;

namespace GestionCurricular.Api.Contracts;

/// <summary>Correo de la cuenta cuya contraseña se quiere recuperar.</summary>
public sealed record SolicitarRecuperacionRequest
{
    [Required, EmailAddress, MaxLength(150)]
    public required string Correo { get; init; }
}

/// <summary>Código recibido por correo.</summary>
public sealed record VerificarCodigoRecuperacionRequest
{
    [Required, EmailAddress, MaxLength(150)]
    public required string Correo { get; init; }

    [Required, RegularExpression(@"^[0-9]{6}$", ErrorMessage = "El código debe tener 6 dígitos.")]
    public required string Codigo { get; init; }
}

/// <summary>Autorización de un solo uso para elegir la contraseña nueva.</summary>
public sealed record CodigoRecuperacionVerificadoResponse(string Token);
