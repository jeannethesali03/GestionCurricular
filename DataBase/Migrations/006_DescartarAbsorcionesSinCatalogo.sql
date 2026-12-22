USE Gestion_curricular;

UPDATE Planes_estudio
SET justificacion_absorcion = COALESCE(
        justificacion_absorcion,
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.planAbsorcion.justificacion')),
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.justificacion'))
    ),
    politicas_absorcion = COALESCE(
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.planAbsorcion.politicas')),
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.politicas')),
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.legacy'))
    )
WHERE JSON_VALID(politicas_absorcion)
  AND JSON_TYPE(politicas_absorcion) = 'OBJECT'
  AND JSON_LENGTH(JSON_EXTRACT(politicas_absorcion, '$.planAbsorcion.pares')) = 2
  AND JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.planAbsorcion.pares[0].absorbe')) LIKE 'ALG101%'
  AND JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.planAbsorcion.pares[0].absorbida')) LIKE 'MAT100%'
  AND JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.planAbsorcion.pares[1].absorbe')) LIKE 'ISI301%'
  AND JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.planAbsorcion.pares[1].absorbida')) LIKE 'BDD200%';
