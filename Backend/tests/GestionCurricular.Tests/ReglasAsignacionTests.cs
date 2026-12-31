using GestionCurricular.Api.Services;

namespace GestionCurricular.Tests;

public class ReglasAsignacionTests
{
    [Theory]
    [InlineData("SUPER_USUARIO", null, "USUARIO", 4, true)]
    [InlineData("SUPER_USUARIO", 2, "ADMINISTRADOR", 4, true)]
    [InlineData("SUPER_USUARIO", 2, "SUPER_USUARIO", 2, false)]
    [InlineData("SUPER_USUARIO", 2, "USUARIO", null, false)]
    [InlineData("ADMINISTRADOR", 4, "USUARIO", 4, true)]
    [InlineData("ADMINISTRADOR", 4, "USUARIO", 2, false)]
    [InlineData("ADMINISTRADOR", 4, "ADMINISTRADOR", 4, false)]
    [InlineData("ADMINISTRADOR", 4, "SUPER_USUARIO", 4, false)]
    [InlineData("ADMINISTRADOR", null, "USUARIO", null, false)]
    [InlineData("USUARIO", 4, "USUARIO", 4, false)]
    public void RespetaElAlcanceDeCadaRol(
        string rolActor, int? facultadActor, string rolDestino, int? facultadDestino, bool esperado) =>
        Assert.Equal(esperado, ReglasAsignacion.PuedeGestionar(
            rolActor, facultadActor, rolDestino, facultadDestino));

    [Theory]
    [InlineData("SUPER_USUARIO", null, "SUPER_USUARIO", null, true)]
    [InlineData("SUPER_USUARIO", null, "ADMINISTRADOR", 2, true)]
    [InlineData("ADMINISTRADOR", 1, "USUARIO", 1, true)]
    [InlineData("ADMINISTRADOR", 1, "USUARIO", 2, false)]
    [InlineData("ADMINISTRADOR", 1, "USUARIO", null, false)]
    [InlineData("ADMINISTRADOR", 1, "ADMINISTRADOR", 1, false)]
    [InlineData("ADMINISTRADOR", 1, "SUPER_USUARIO", null, false)]
    [InlineData("USUARIO", 1, "USUARIO", 1, false)]
    [InlineData(null, null, "USUARIO", null, false)]
    public void PuedeAdministrarCuenta(string? actor, int? facultad, string destino, int? facultadDestino, bool esperado) =>
        Assert.Equal(esperado, ReglasAsignacion.PuedeAdministrarCuenta(actor, facultad, destino, facultadDestino));
}
