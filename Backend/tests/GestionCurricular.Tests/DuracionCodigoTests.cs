using GestionCurricular.Api.Services;

namespace GestionCurricular.Tests;

public class DuracionCodigoTests
{
    [Theory]
    [InlineData(10, "10 minutos")]
    [InlineData(0.2, "1 minuto")]
    [InlineData(1440, "24 horas")]
    [InlineData(61, "1 hora y 1 minuto")]
    [InlineData(1439.5, "24 horas")]
    [InlineData(150, "2 horas y 30 minutos")]
    public void DescribirDuracion(double minutos, string esperado) =>
        Assert.Equal(esperado, CodigosDesactivacionService.DescribirDuracion(TimeSpan.FromMinutes(minutos)));
}
