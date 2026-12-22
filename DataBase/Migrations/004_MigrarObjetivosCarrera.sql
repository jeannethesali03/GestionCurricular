USE Gestion_curricular;

INSERT INTO Objetivos_carrera (id_plan, tipo_objetivo, descripcion_objetivo)
SELECT plan.id_plan, 'general',
       NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(plan.diagnostico, '$.objetivosCarrera.objetivoGeneral'))), '')
FROM Planes_estudio AS plan
WHERE NOT EXISTS (
        SELECT 1
        FROM Objetivos_carrera AS objetivo
        WHERE objetivo.id_plan = plan.id_plan
          AND objetivo.tipo_objetivo = 'general'
    )
  AND JSON_VALID(plan.diagnostico)
  AND JSON_UNQUOTE(JSON_EXTRACT(plan.diagnostico, '$.objetivosCarrera.objetivoGeneral')) IS NOT NULL
  AND NULLIF(TRIM(JSON_UNQUOTE(JSON_EXTRACT(plan.diagnostico, '$.objetivosCarrera.objetivoGeneral'))), '') IS NOT NULL;

INSERT INTO Objetivos_carrera (id_plan, tipo_objetivo, descripcion_objetivo)
SELECT plan.id_plan, 'especifico', NULLIF(TRIM(especifico.descripcion), '')
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    plan.diagnostico,
    '$.objetivosCarrera.objetivosEspecificos[*]' COLUMNS (
        descripcion MEDIUMTEXT PATH '$'
    )
) AS especifico
WHERE JSON_VALID(plan.diagnostico)
  AND NOT EXISTS (
        SELECT 1
        FROM Objetivos_carrera AS objetivo
        WHERE objetivo.id_plan = plan.id_plan
          AND objetivo.tipo_objetivo = 'especifico'
    )
  AND NULLIF(TRIM(especifico.descripcion), '') IS NOT NULL;

UPDATE Planes_estudio
SET diagnostico = CASE
    WHEN JSON_VALID(diagnostico)
      AND JSON_TYPE(diagnostico) = 'OBJECT'
      AND JSON_REMOVE(diagnostico, '$.objetivosCarrera') IN ('{}', 'null')
        THEN NULL
    WHEN JSON_VALID(diagnostico)
      AND JSON_TYPE(diagnostico) = 'OBJECT'
        THEN JSON_REMOVE(diagnostico, '$.objetivosCarrera')
    ELSE diagnostico
END
WHERE JSON_VALID(diagnostico)
  AND JSON_CONTAINS_PATH(diagnostico, 'one', '$.objetivosCarrera');
