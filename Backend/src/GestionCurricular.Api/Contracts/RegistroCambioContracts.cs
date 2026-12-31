using System.ComponentModel.DataAnnotations;

namespace GestionCurricular.Api.Contracts;

/// <summary>Filtros y página del registro de cambios. Las fechas son instantes: desde inclusive, hasta exclusive.</summary>
public sealed record FiltroRegistroCambios
{
    [MaxLength(150)] public string? Usuario { get; init; }
    [MaxLength(200)] public string? Titulo { get; init; }
    [MaxLength(30)] public string? Tipo { get; init; }
    public DateTimeOffset? Desde { get; init; }
    public DateTimeOffset? Hasta { get; init; }
    [Range(1, 1_000_000)] public int Pagina { get; init; } = 1;
    [Range(1, 100)] public int Tamano { get; init; } = 15;
}

/// <summary>Cambio realizado por un usuario. En el listado los contenidos vienen recortados.</summary>
public sealed record RegistroCambioResponse(
    int IdRegistroCambio,
    string NombreUsuario,
    string CorreoUsuario,
    string? RolUsuario,
    string? TipoCambio,
    string TituloCambio,
    string? DatoNuevo,
    string? DatoAnterior,
    DateTimeOffset FechaHora);

public sealed record PaginaRegistroCambiosResponse(int Total, IReadOnlyList<RegistroCambioResponse> Registros);
