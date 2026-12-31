using System.ComponentModel.DataAnnotations;

namespace GestionCurricular.Api.Contracts;

/// <summary>Planes y asignaturas que se asignarán a uno o varios usuarios de la misma facultad.</summary>
public sealed record CrearAsignacionesRequest
{
    [Required, MinLength(1)]
    public required IReadOnlyList<int> IdsUsuarios { get; init; }

    [Required]
    public required IReadOnlyList<int> IdsPlanes { get; init; }

    [Required]
    public required IReadOnlyList<int> IdsAsignaturas { get; init; }
}

/// <summary>Resultado de guardar un conjunto de asignaciones.</summary>
public sealed record CrearAsignacionesResponse(int Creadas, int Reactivadas, int Existentes);

/// <summary>Código recibido por correo para confirmar la desactivación de una asignación.</summary>
public sealed record ConfirmarDesactivacionAsignacionRequest
{
    [Required, RegularExpression("^[0-9]{6}$")]
    public required string Codigo { get; init; }
}

/// <summary>Asignación de un plan ("planes") o una asignatura ("asignaturas") a un usuario.</summary>
public sealed record AsignacionResponse(
    int IdAsignacion,
    string Tipo,
    int IdElemento,
    string CodigoElemento,
    string NombreElemento,
    int? IdFacultad,
    string NombreFacultad,
    string NombreSede,
    int IdUsuario,
    string NombreUsuario,
    string Correo,
    string Rol,
    string Estado);

/// <summary>Usuario disponible para recibir asignaciones.</summary>
public sealed record UsuarioAsignacionOpcionResponse(
    int IdUsuario,
    string NombreCompleto,
    string Correo,
    string Rol,
    int IdFacultad);

/// <summary>Plan o asignatura disponible para asignar.</summary>
public sealed record ElementoAsignacionOpcionResponse(
    int IdElemento,
    string Codigo,
    string Nombre,
    int IdFacultad);

/// <summary>Facultad dentro del alcance de quien asigna.</summary>
public sealed record FacultadAsignacionOpcionResponse(
    int IdFacultad,
    string NombreFacultad,
    string NombreSede);

/// <summary>Catálogos disponibles en la pantalla de asignaciones.</summary>
public sealed record AsignacionesOpcionesResponse(
    IReadOnlyList<FacultadAsignacionOpcionResponse> Facultades,
    IReadOnlyList<UsuarioAsignacionOpcionResponse> Usuarios,
    IReadOnlyList<ElementoAsignacionOpcionResponse> Planes,
    IReadOnlyList<ElementoAsignacionOpcionResponse> Asignaturas);
