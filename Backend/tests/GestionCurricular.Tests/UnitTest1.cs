using GestionCurricular.Domain.Entities;
using GestionCurricular.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace GestionCurricular.Tests;

public class UnitTest1
{
    [Fact]
    public void ModelContainsAllEntitiesAndCompositePrerequisiteKey()
    {
        var options = new DbContextOptionsBuilder<GestionCurricularDbContext>()
            .UseMySQL("Server=localhost;Database=Gestion_curricular;User=root;Password=test")
            .Options;

        using var context = new GestionCurricularDbContext(options);
        var model = context.Model;

        Assert.Equal(37, model.GetEntityTypes().Count());
        Assert.NotNull(model.FindEntityType(typeof(PlanAsignatura)));
        Assert.Equal(
            "imagen",
            model.FindEntityType(typeof(MaterialDidactico))!
                .FindProperty(nameof(MaterialDidactico.Imagen))!
                .GetColumnName());
        Assert.True(model.FindEntityType(typeof(Facultad))!
            .GetIndexes()
            .Single(index => index.Properties.Select(property => property.Name)
                .SequenceEqual([nameof(Facultad.IdSede), nameof(Facultad.NombreFacultad)]))
            .IsUnique);
        Assert.True(model.FindEntityType(typeof(Carrera))!
            .GetIndexes()
            .Single(index => index.Properties.Select(property => property.Name)
                .SequenceEqual([nameof(Carrera.IdFacultad), nameof(Carrera.NombreCarrera)]))
            .IsUnique);
        Assert.Null(model.FindEntityType(typeof(Asignatura))!
            .FindProperty("NumeroOrden"));
        Assert.Null(model.FindEntityType(typeof(Asignatura))!
            .FindProperty("CicloAcademico"));

        var prerequisite = model.FindEntityType(typeof(PrerrequisitoAsignatura));
        Assert.NotNull(prerequisite);
        Assert.Equal(
            2,
            prerequisite.FindPrimaryKey()!.Properties.Count);

        var accountStatus = model.FindEntityType(typeof(Usuario))!
            .FindProperty(nameof(Usuario.EstadoCuenta))!
            .GetTypeMapping()
            .Converter!;
        Assert.Equal("activo", accountStatus.ConvertToProvider(EstadoCuenta.Activo));

        var assignmentStatus = model.FindEntityType(typeof(Asignatura))!
            .FindProperty(nameof(Asignatura.EstadoAsignatura))!
            .GetTypeMapping()
            .Converter!;
        Assert.Equal("activo", assignmentStatus.ConvertToProvider(EstadoAsignatura.Activo));
        Assert.Equal("inactivo", assignmentStatus.ConvertToProvider(EstadoAsignatura.Inactivo));

        var planCareerRelationship = model.FindEntityType(typeof(PlanEstudio))!
            .GetForeignKeys()
            .Single(foreignKey => foreignKey.Properties
                .Any(property => property.Name == nameof(PlanEstudio.IdCarrera)));
        Assert.True(planCareerRelationship.IsRequired);

        var stateFreeTypes = new[]
        {
            typeof(AsignaturaCarrera),
            typeof(UnidadDidactica),
            typeof(Contenido),
            typeof(ObjetivoAsignatura),
            typeof(TematicaLey),
            typeof(ReferenciaBibliograficaAsignatura),
            typeof(PrerrequisitoAsignatura),
            typeof(PrerrequisitoNoAsignatura),
            typeof(ActividadesArea),
            typeof(Actividad),
            typeof(OrientacionMetodologica),
            typeof(RequisitoPermanenciaGraduacion),
            typeof(EvaluacionAprendizaje),
            typeof(ItemJustificacion),
            typeof(MaterialDidactico),
            typeof(ObjetivoCarrera),
            typeof(PerfilCurricular),
            typeof(PerfilIngreso),
            typeof(PerfilEgreso),
            typeof(ReferenciaBibliograficaPlan),
            typeof(PlanAbsorcion),
            typeof(MatrizCambio),
            typeof(MatrizCongruencia),
            typeof(MatrizCongruenciaAsignatura),
            typeof(FuenteElectronicaAsignatura)
        };

        foreach (var entityType in stateFreeTypes)
        {
            Assert.Null(model.FindEntityType(entityType)!
                .FindProperty("EstadoRegistro"));
        }

        foreach (var asignacion in new[] { typeof(UsuarioParticipantePlan), typeof(UsuarioParticipanteAsignatura) })
        {
            Assert.Equal(
                "estado_registro",
                model.FindEntityType(asignacion)!.FindProperty("EstadoRegistro")!.GetColumnName());
        }

        Assert.Equal(
            "estado_registro",
            model.FindEntityType(typeof(Asignatura))!
                .FindProperty(nameof(Asignatura.EstadoAsignatura))!
                .GetColumnName());
        Assert.Equal(
            "Actividades_areas",
            model.FindEntityType(typeof(ActividadesArea))!.GetTableName());
        Assert.Equal(
            "Fuentes_electronicas_asignatura",
            model.FindEntityType(typeof(FuenteElectronicaAsignatura))!.GetTableName());
    }
}
