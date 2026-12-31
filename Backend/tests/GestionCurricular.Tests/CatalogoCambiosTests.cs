using GestionCurricular.Api.Services.Auditoria;
using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Tests;

public class CatalogoCambiosTests
{
    // Si esta prueba falla, se agregó una tabla o columna que nadie auditaría.
    [Fact]
    public void TodoElModeloEstaEnElCatalogoOExcluidoAProposito()
    {
        using var db = new GestionCurricularDbContext(new DbContextOptionsBuilder<GestionCurricularDbContext>()
            .UseMySQL("Server=localhost;Database=Gestion_curricular;User=root;Password=test").Options);
        var faltantes = new List<string>();
        foreach (var entidad in db.Model.GetEntityTypes())
        {
            var tipo = entidad.ClrType;
            if (CatalogoCambios.Campos.TryGetValue(tipo, out var campos))
            {
                faltantes.AddRange(entidad.GetProperties()
                    .Where(item => !item.IsPrimaryKey()
                        && campos.All(campo => campo.Propiedad != item.Name)
                        && !CatalogoCambios.PropiedadesIgnoradas.Contains((tipo, item.Name)))
                    .Select(item => $"{tipo.Name}.{item.Name}"));
            }
            else if (!CatalogoCambios.Filas.ContainsKey(tipo)
                && !CatalogoCambios.Especiales.Contains(tipo)
                && !CatalogoCambios.Ignoradas.Contains(tipo))
            {
                faltantes.Add(tipo.Name);
            }
        }

        Assert.Empty(faltantes);
    }

    [Theory]
    [InlineData(false, true, TiposCambio.Insercion)]
    [InlineData(true, false, TiposCambio.Eliminacion)]
    [InlineData(true, true, TiposCambio.Edicion)]
    public void ClasificaSegunElContenido(bool habia, bool queda, string esperado) =>
        Assert.Equal(esperado, CatalogoCambios.Clasificar(habia, queda));

    [Fact]
    public void ClasificaLosCambiosDeEstado()
    {
        Assert.Equal(TiposCambio.Desactivacion,
            CatalogoCambios.ClasificarEstado(EstadoRegistro.Activo, EstadoRegistro.Inactivo));
        Assert.Equal(TiposCambio.Reactivacion,
            CatalogoCambios.ClasificarEstado(EstadoPlanEstudio.Desactivado, EstadoPlanEstudio.Borrador));
        Assert.Equal(TiposCambio.Edicion,
            CatalogoCambios.ClasificarEstado(EstadoPlanEstudio.Borrador, EstadoPlanEstudio.Aprobado));
    }

    [Fact]
    public void UnaImagenIncrustadaNoSeCopiaAlRegistro()
    {
        var texto = CatalogoCambios.Formatear("data:image/png;base64," + new string('A', 50_000))!;
        Assert.StartsWith("Imagen adjunta", texto);
        Assert.True(texto.Length < 100);
    }
}
