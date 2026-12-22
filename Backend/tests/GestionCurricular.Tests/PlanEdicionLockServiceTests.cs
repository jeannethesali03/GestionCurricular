using GestionCurricular.Api.Services;

namespace GestionCurricular.Tests;

public sealed class PlanEdicionLockServiceTests
{
    [Fact]
    public void BloqueaUnaSeccionDelPlanParaUsuariosDistintos()
    {
        var locks = new PlanEdicionLockService();

        Assert.True(locks.Adquirir(10, "fundamentacion", "1", "Usuario Uno").Adquirido);

        var ocupado = locks.Adquirir(10, "fundamentacion", "2", "Usuario Dos");
        Assert.False(ocupado.Adquirido);
        Assert.Equal("Usuario Uno", ocupado.NombreUsuario);

        Assert.True(locks.Adquirir(10, "justificacion", "2", "Usuario Dos").Adquirido);
        Assert.True(locks.Adquirir(11, "fundamentacion", "2", "Usuario Dos").Adquirido);

        var bloqueos = locks.ObtenerBloqueos(
            10,
            "2",
            ["fundamentacion", "justificacion"]);
        Assert.Equal("Usuario Uno", bloqueos["fundamentacion"]);
        Assert.DoesNotContain("justificacion", bloqueos.Keys);
    }

    [Fact]
    public void SoloElPropietarioPuedeRenovarOLiberar()
    {
        var locks = new PlanEdicionLockService();
        locks.Adquirir(10, "fundamentacion", "1", "Usuario Uno");

        Assert.False(locks.Renovar(10, "fundamentacion", "2"));
        locks.Liberar(10, "fundamentacion", "2");
        Assert.False(locks.Adquirir(10, "fundamentacion", "2", "Usuario Dos").Adquirido);

        locks.Liberar(10, "fundamentacion", "1");
        Assert.True(locks.Adquirir(10, "fundamentacion", "2", "Usuario Dos").Adquirido);
    }
}
