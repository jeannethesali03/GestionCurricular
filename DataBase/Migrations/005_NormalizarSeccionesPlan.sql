USE Gestion_curricular;

SET @ddl = IF(
    NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE()
          AND table_name = 'Tematica_ley'
          AND column_name = 'id_plan'
    ),
    'ALTER TABLE Tematica_ley ADD COLUMN id_plan INT NULL',
    'SELECT 1'
);
PREPARE migracion FROM @ddl;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;

SET @ddl = IF(
    NOT EXISTS (
        SELECT 1 FROM information_schema.key_column_usage
        WHERE table_schema = DATABASE()
          AND table_name = 'Tematica_ley'
          AND column_name = 'id_plan'
          AND referenced_table_name = 'Planes_estudio'
    ),
    'ALTER TABLE Tematica_ley ADD CONSTRAINT FK_Tematica_ley_Planes_estudio FOREIGN KEY (id_plan) REFERENCES Planes_estudio(id_plan)',
    'SELECT 1'
);
PREPARE migracion FROM @ddl;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;

SET @ddl = IF(
    NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE()
          AND table_name = 'Planes_estudio'
          AND column_name = 'justificacion_absorcion'
    ),
    'ALTER TABLE Planes_estudio ADD COLUMN justificacion_absorcion MEDIUMTEXT NULL',
    'SELECT 1'
);
PREPARE migracion FROM @ddl;
EXECUTE migracion;
DEALLOCATE PREPARE migracion;

INSERT INTO Perfiles_curriculares (id_plan)
SELECT DISTINCT plan.id_plan
FROM Planes_estudio AS plan
WHERE JSON_VALID(plan.diagnostico)
  AND (
      JSON_LENGTH(JSON_EXTRACT(plan.diagnostico, '$.perfilIngreso')) > 0
      OR JSON_LENGTH(JSON_EXTRACT(plan.diagnostico, '$.perfilProfesional')) > 0
  )
  AND NOT EXISTS (
      SELECT 1 FROM Perfiles_curriculares AS perfil
      WHERE perfil.id_plan = plan.id_plan
  );

INSERT INTO Perfil_ingreso (id_perfil_curricular, nombre, descripcion)
SELECT perfil.id_perfil_curricular, item.nombre, COALESCE(item.descripcion, '')
FROM Planes_estudio AS plan
JOIN Perfiles_curriculares AS perfil ON perfil.id_plan = plan.id_plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.diagnostico) THEN plan.diagnostico ELSE JSON_OBJECT() END,
    '$.perfilIngreso[*]' COLUMNS (
        nombre MEDIUMTEXT PATH '$.titulo' NULL ON EMPTY NULL ON ERROR,
        descripcion MEDIUMTEXT PATH '$.descripcion' NULL ON EMPTY NULL ON ERROR
    )
) AS item
WHERE NOT EXISTS (
    SELECT 1 FROM Perfil_ingreso AS existente
    WHERE existente.id_perfil_curricular = perfil.id_perfil_curricular
      AND existente.nombre <=> item.nombre
      AND existente.descripcion = COALESCE(item.descripcion, '')
);

INSERT INTO Perfil_egreso (id_perfil_curricular, nombre, descripcion)
SELECT perfil.id_perfil_curricular, item.nombre, COALESCE(item.descripcion, '')
FROM Planes_estudio AS plan
JOIN Perfiles_curriculares AS perfil ON perfil.id_plan = plan.id_plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.diagnostico) THEN plan.diagnostico ELSE JSON_OBJECT() END,
    '$.perfilProfesional[*]' COLUMNS (
        nombre MEDIUMTEXT PATH '$.titulo' NULL ON EMPTY NULL ON ERROR,
        descripcion MEDIUMTEXT PATH '$.descripcion' NULL ON EMPTY NULL ON ERROR
    )
) AS item
WHERE NOT EXISTS (
    SELECT 1 FROM Perfil_egreso AS existente
    WHERE existente.id_perfil_curricular = perfil.id_perfil_curricular
      AND existente.nombre <=> item.nombre
      AND existente.descripcion = COALESCE(item.descripcion, '')
);

INSERT INTO Materiales_didacticos (id_plan, nombre, descripcion, imagen)
SELECT plan.id_plan, item.nombre, item.descripcion,
       CASE
           WHEN item.imagenes IS NULL OR item.imagenes = 'null' THEN NULL
           WHEN JSON_VALID(item.imagenes) AND JSON_TYPE(item.imagenes) = 'ARRAY' THEN
               CASE
                   WHEN JSON_LENGTH(item.imagenes) = 0 THEN NULL
                   WHEN JSON_TYPE(JSON_EXTRACT(item.imagenes, '$[0]')) = 'STRING'
                       THEN JSON_UNQUOTE(JSON_EXTRACT(item.imagenes, '$[0]'))
                   ELSE JSON_UNQUOTE(JSON_EXTRACT(item.imagenes, '$[0].url'))
               END
           WHEN JSON_VALID(item.imagenes) AND JSON_TYPE(item.imagenes) = 'OBJECT'
               THEN JSON_UNQUOTE(JSON_EXTRACT(item.imagenes, '$.url'))
           WHEN JSON_VALID(item.imagenes) AND JSON_TYPE(item.imagenes) = 'STRING'
               THEN JSON_UNQUOTE(item.imagenes)
           ELSE item.imagenes
       END
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.politicas_implementacion)
         THEN plan.politicas_implementacion ELSE JSON_OBJECT() END,
    '$.materiales[*]' COLUMNS (
        nombre VARCHAR(150) PATH '$.titulo' NULL ON EMPTY NULL ON ERROR,
        descripcion MEDIUMTEXT PATH '$.descripcion' NULL ON EMPTY NULL ON ERROR,
        imagenes MEDIUMTEXT PATH '$.imagenes' NULL ON EMPTY NULL ON ERROR
    )
) AS item
WHERE NOT EXISTS (
    SELECT 1 FROM Materiales_didacticos AS existente
    WHERE existente.id_plan = plan.id_plan
      AND existente.nombre <=> item.nombre
      AND existente.descripcion <=> item.descripcion
      AND existente.imagen <=> CASE
          WHEN item.imagenes IS NULL OR item.imagenes = 'null' THEN NULL
          WHEN JSON_VALID(item.imagenes) AND JSON_TYPE(item.imagenes) = 'ARRAY' THEN
              CASE
                  WHEN JSON_LENGTH(item.imagenes) = 0 THEN NULL
                  WHEN JSON_TYPE(JSON_EXTRACT(item.imagenes, '$[0]')) = 'STRING'
                      THEN JSON_UNQUOTE(JSON_EXTRACT(item.imagenes, '$[0]'))
                  ELSE JSON_UNQUOTE(JSON_EXTRACT(item.imagenes, '$[0].url'))
              END
          WHEN JSON_VALID(item.imagenes) AND JSON_TYPE(item.imagenes) = 'OBJECT'
              THEN JSON_UNQUOTE(JSON_EXTRACT(item.imagenes, '$.url'))
          WHEN JSON_VALID(item.imagenes) AND JSON_TYPE(item.imagenes) = 'STRING'
              THEN JSON_UNQUOTE(item.imagenes)
          ELSE item.imagenes
      END
);

INSERT INTO Orientaciones_metodologicas (id_plan, nombre, descripcion)
SELECT plan.id_plan, item.nombre, item.descripcion
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.orientacion_metodologica)
         THEN plan.orientacion_metodologica ELSE JSON_OBJECT() END,
    '$.orientaciones[*]' COLUMNS (
        nombre MEDIUMTEXT PATH '$.titulo' NULL ON EMPTY NULL ON ERROR,
        descripcion MEDIUMTEXT PATH '$.descripcion' NULL ON EMPTY NULL ON ERROR
    )
) AS item
WHERE NOT EXISTS (
    SELECT 1 FROM Orientaciones_metodologicas AS existente
    WHERE existente.id_plan = plan.id_plan
      AND existente.nombre <=> item.nombre
      AND existente.descripcion <=> item.descripcion
);

INSERT INTO Evaluacion_aprendizaje (id_plan, nombre, descripcion)
SELECT plan.id_plan, item.nombre, item.descripcion
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.politicas_implementacion)
         THEN plan.politicas_implementacion ELSE JSON_OBJECT() END,
    '$.evaluacionAprendizajes[*]' COLUMNS (
        nombre MEDIUMTEXT PATH '$.titulo' NULL ON EMPTY NULL ON ERROR,
        descripcion MEDIUMTEXT PATH '$.descripcion' NULL ON EMPTY NULL ON ERROR
    )
) AS item
WHERE NOT EXISTS (
    SELECT 1 FROM Evaluacion_aprendizaje AS existente
    WHERE existente.id_plan = plan.id_plan
      AND existente.nombre <=> item.nombre
      AND existente.descripcion <=> item.descripcion
);

INSERT INTO Requisitos_permanencia_graduacion (id_plan, nombre, descripcion)
SELECT plan.id_plan, item.nombre, item.descripcion
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.requisitos_permanencia_graduacion)
         THEN plan.requisitos_permanencia_graduacion ELSE JSON_OBJECT() END,
    '$.permanencia.requisitos[*]' COLUMNS (
        nombre MEDIUMTEXT PATH '$.titulo' NULL ON EMPTY NULL ON ERROR,
        descripcion MEDIUMTEXT PATH '$.descripcion' NULL ON EMPTY NULL ON ERROR
    )
) AS item
WHERE NOT EXISTS (
    SELECT 1 FROM Requisitos_permanencia_graduacion AS existente
    WHERE existente.id_plan = plan.id_plan
      AND existente.nombre <=> item.nombre
      AND existente.descripcion <=> item.descripcion
);

INSERT INTO Tematica_ley (id_plan, id_asignatura, nombre, legislacion, otras_estrategias)
SELECT plan.id_plan, asignatura.id_asignatura, bloque.nombre, bloque.legislacion, bloque.estrategias
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.diagnostico) THEN plan.diagnostico ELSE JSON_OBJECT() END,
    '$.tematicaLey[*]' COLUMNS (
        nombre MEDIUMTEXT PATH '$.tematica' NULL ON EMPTY NULL ON ERROR,
        legislacion MEDIUMTEXT PATH '$.legislacion' NULL ON EMPTY NULL ON ERROR,
        estrategias MEDIUMTEXT PATH '$.estrategias' NULL ON EMPTY NULL ON ERROR,
        asignaturas MEDIUMTEXT PATH '$.asignaturasSeleccionadas' NULL ON EMPTY NULL ON ERROR
    )
) AS bloque
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(bloque.asignaturas) AND JSON_TYPE(bloque.asignaturas) = 'ARRAY'
         THEN bloque.asignaturas ELSE JSON_ARRAY() END,
    '$[*]' COLUMNS (referencia VARCHAR(500) PATH '$' NULL ON EMPTY NULL ON ERROR)
) AS seleccion
JOIN Asignaturas AS asignatura
    ON (seleccion.referencia REGEXP '^[0-9]+$'
        AND asignatura.id_asignatura = CAST(seleccion.referencia AS UNSIGNED))
    OR asignatura.codigo_asignatura = TRIM(SUBSTRING_INDEX(seleccion.referencia, '·', 1))
    OR asignatura.nombre_asignatura = TRIM(seleccion.referencia)
JOIN Plan_Asignaturas AS incluida
    ON incluida.id_plan = plan.id_plan
   AND incluida.id_asignatura = asignatura.id_asignatura
WHERE NOT EXISTS (
    SELECT 1 FROM Tematica_ley AS existente
    WHERE existente.id_plan = plan.id_plan
      AND existente.id_asignatura = asignatura.id_asignatura
      AND existente.nombre <=> bloque.nombre
      AND existente.legislacion <=> bloque.legislacion
      AND existente.otras_estrategias <=> bloque.estrategias
);

INSERT INTO Tematica_ley (id_plan, id_asignatura, nombre, legislacion, otras_estrategias)
SELECT plan.id_plan, NULL, bloque.nombre, bloque.legislacion, bloque.estrategias
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.diagnostico) THEN plan.diagnostico ELSE JSON_OBJECT() END,
    '$.tematicaLey[*]' COLUMNS (
        nombre MEDIUMTEXT PATH '$.tematica' NULL ON EMPTY NULL ON ERROR,
        legislacion MEDIUMTEXT PATH '$.legislacion' NULL ON EMPTY NULL ON ERROR,
        estrategias MEDIUMTEXT PATH '$.estrategias' NULL ON EMPTY NULL ON ERROR,
        asignaturas MEDIUMTEXT PATH '$.asignaturasSeleccionadas' NULL ON EMPTY NULL ON ERROR
    )
) AS bloque
WHERE (
    bloque.asignaturas IS NULL
    OR JSON_LENGTH(bloque.asignaturas) = 0
    OR NOT EXISTS (
        SELECT 1
        FROM JSON_TABLE(bloque.asignaturas, '$[*]' COLUMNS (
            referencia VARCHAR(500) PATH '$' NULL ON EMPTY NULL ON ERROR
        )) AS seleccion
        JOIN Asignaturas AS asignatura
            ON (seleccion.referencia REGEXP '^[0-9]+$'
                AND asignatura.id_asignatura = CAST(seleccion.referencia AS UNSIGNED))
            OR asignatura.codigo_asignatura = TRIM(SUBSTRING_INDEX(seleccion.referencia, '·', 1))
            OR asignatura.nombre_asignatura = TRIM(seleccion.referencia)
        JOIN Plan_Asignaturas AS incluida
            ON incluida.id_plan = plan.id_plan
           AND incluida.id_asignatura = asignatura.id_asignatura
    )
)
AND NOT EXISTS (
    SELECT 1 FROM Tematica_ley AS existente
    WHERE existente.id_plan = plan.id_plan
      AND existente.id_asignatura IS NULL
      AND existente.nombre <=> bloque.nombre
      AND existente.legislacion <=> bloque.legislacion
      AND existente.otras_estrategias <=> bloque.estrategias
);

INSERT INTO Plan_absorcion (id_plan, id_asignatura, id_asignatura_equivalente)
SELECT plan.id_plan, actual.id_asignatura, equivalente.id_asignatura
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.politicas_absorcion)
         THEN plan.politicas_absorcion ELSE JSON_OBJECT() END,
    '$.planAbsorcion.pares[*]' COLUMNS (
        absorbe VARCHAR(500) PATH '$.absorbe' NULL ON EMPTY NULL ON ERROR,
        absorbida VARCHAR(500) PATH '$.absorbida' NULL ON EMPTY NULL ON ERROR
    )
) AS par
JOIN Asignaturas AS actual
    ON (par.absorbe REGEXP '^[0-9]+$'
        AND actual.id_asignatura = CAST(par.absorbe AS UNSIGNED))
    OR actual.codigo_asignatura = TRIM(SUBSTRING_INDEX(par.absorbe, '·', 1))
    OR actual.nombre_asignatura = TRIM(par.absorbe)
JOIN Plan_Asignaturas AS incluida
    ON incluida.id_plan = plan.id_plan
   AND incluida.id_asignatura = actual.id_asignatura
JOIN Asignaturas AS equivalente
    ON (par.absorbida REGEXP '^[0-9]+$'
        AND equivalente.id_asignatura = CAST(par.absorbida AS UNSIGNED))
    OR equivalente.codigo_asignatura = TRIM(SUBSTRING_INDEX(par.absorbida, '·', 1))
    OR equivalente.nombre_asignatura = TRIM(par.absorbida)
WHERE NOT EXISTS (
    SELECT 1 FROM Plan_absorcion AS existente
    WHERE existente.id_plan = plan.id_plan
      AND existente.id_asignatura = actual.id_asignatura
      AND existente.id_asignatura_equivalente = equivalente.id_asignatura
);

INSERT INTO Matriz_congruencia (id_plan, id_objetivo_carrera, competencia_diagnostico)
SELECT plan.id_plan, objetivo.id_objetivo_carrera, matriz.competencia
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.diagnostico) THEN plan.diagnostico ELSE JSON_OBJECT() END,
    '$.matrizCongruencia[*]' COLUMNS (
        texto_objetivo MEDIUMTEXT PATH '$.textoObjetivo' NULL ON EMPTY NULL ON ERROR,
        competencia MEDIUMTEXT PATH '$.competencia' NULL ON EMPTY NULL ON ERROR
    )
) AS matriz
JOIN Objetivos_carrera AS objetivo
    ON objetivo.id_plan = plan.id_plan
   AND objetivo.tipo_objetivo = 'especifico'
   AND objetivo.descripcion_objetivo = matriz.texto_objetivo
WHERE NOT EXISTS (
    SELECT 1 FROM Matriz_congruencia AS existente
    WHERE existente.id_plan = plan.id_plan
      AND existente.id_objetivo_carrera = objetivo.id_objetivo_carrera
      AND existente.competencia_diagnostico <=> matriz.competencia
);

INSERT INTO Matriz_congruencia_asignatura (id_matriz_congruencia, id_asignatura)
SELECT matriz_destino.id_matriz_congruencia, asignatura.id_asignatura
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.diagnostico) THEN plan.diagnostico ELSE JSON_OBJECT() END,
    '$.matrizCongruencia[*]' COLUMNS (
        texto_objetivo MEDIUMTEXT PATH '$.textoObjetivo' NULL ON EMPTY NULL ON ERROR,
        competencia MEDIUMTEXT PATH '$.competencia' NULL ON EMPTY NULL ON ERROR,
        asignaturas MEDIUMTEXT PATH '$.asignaturasSeleccionadas' NULL ON EMPTY NULL ON ERROR
    )
) AS matriz
JOIN Objetivos_carrera AS objetivo
    ON objetivo.id_plan = plan.id_plan
   AND objetivo.tipo_objetivo = 'especifico'
   AND objetivo.descripcion_objetivo = matriz.texto_objetivo
JOIN Matriz_congruencia AS matriz_destino
    ON matriz_destino.id_plan = plan.id_plan
   AND matriz_destino.id_objetivo_carrera = objetivo.id_objetivo_carrera
   AND matriz_destino.competencia_diagnostico <=> matriz.competencia
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(matriz.asignaturas) AND JSON_TYPE(matriz.asignaturas) = 'ARRAY'
         THEN matriz.asignaturas ELSE JSON_ARRAY() END,
    '$[*]' COLUMNS (referencia VARCHAR(500) PATH '$' NULL ON EMPTY NULL ON ERROR)
) AS seleccion
JOIN Asignaturas AS asignatura
    ON (seleccion.referencia REGEXP '^[0-9]+$'
        AND asignatura.id_asignatura = CAST(seleccion.referencia AS UNSIGNED))
    OR asignatura.codigo_asignatura = TRIM(SUBSTRING_INDEX(seleccion.referencia, '·', 1))
WHERE NOT EXISTS (
    SELECT 1 FROM Matriz_congruencia_asignatura AS existente
    WHERE existente.id_matriz_congruencia = matriz_destino.id_matriz_congruencia
      AND existente.id_asignatura = asignatura.id_asignatura
);

INSERT INTO Actividades_areas (id_plan, nombre_area)
SELECT plan.id_plan, area.nombre
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.politicas_implementacion)
         THEN plan.politicas_implementacion ELSE JSON_OBJECT() END,
    '$.programacionActividades[*]' COLUMNS (
        nombre MEDIUMTEXT PATH '$.nombreArea' NULL ON EMPTY NULL ON ERROR
    )
) AS area
WHERE NOT EXISTS (
    SELECT 1 FROM Actividades_areas AS existente
    WHERE existente.id_plan = plan.id_plan
      AND existente.nombre_area <=> area.nombre
);

INSERT INTO Actividades (
    id_area, nombre_actividad, numero_actividad, fecha_inicio, fecha_fin,
    responsable_implementacion, observacion
)
SELECT area_destino.id_area, actividad.nombre, CAST(actividad.orden AS CHAR),
       STR_TO_DATE(CONCAT(actividad.inicio, '-01'), '%Y-%m-%d'),
       STR_TO_DATE(CONCAT(actividad.fin, '-01'), '%Y-%m-%d'),
       COALESCE(NULLIF(actividad.responsable, ''), 'No especificado'),
       actividad.observaciones
FROM Planes_estudio AS plan
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(plan.politicas_implementacion)
         THEN plan.politicas_implementacion ELSE JSON_OBJECT() END,
    '$.programacionActividades[*]' COLUMNS (
        nombre_area MEDIUMTEXT PATH '$.nombreArea' NULL ON EMPTY NULL ON ERROR,
        actividades MEDIUMTEXT PATH '$.actividades' NULL ON EMPTY NULL ON ERROR
    )
) AS area_legacy
JOIN Actividades_areas AS area_destino
    ON area_destino.id_plan = plan.id_plan
   AND area_destino.nombre_area <=> area_legacy.nombre_area
JOIN JSON_TABLE(
    CASE WHEN JSON_VALID(area_legacy.actividades) AND JSON_TYPE(area_legacy.actividades) = 'ARRAY'
         THEN area_legacy.actividades ELSE JSON_ARRAY() END,
    '$[*]' COLUMNS (
        orden FOR ORDINALITY,
        nombre MEDIUMTEXT PATH '$.actividad' NULL ON EMPTY NULL ON ERROR,
        inicio VARCHAR(10) PATH '$.fechaInicio' NULL ON EMPTY NULL ON ERROR,
        fin VARCHAR(10) PATH '$.fechaFin' NULL ON EMPTY NULL ON ERROR,
        responsable MEDIUMTEXT PATH '$.responsable' NULL ON EMPTY NULL ON ERROR,
        observaciones MEDIUMTEXT PATH '$.observaciones' NULL ON EMPTY NULL ON ERROR
    )
) AS actividad
WHERE STR_TO_DATE(CONCAT(actividad.inicio, '-01'), '%Y-%m-%d') IS NOT NULL
  AND STR_TO_DATE(CONCAT(actividad.fin, '-01'), '%Y-%m-%d') IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM Actividades AS existente
      WHERE existente.id_area = area_destino.id_area
        AND existente.numero_actividad = CAST(actividad.orden AS CHAR)
  );

UPDATE Planes_estudio
SET orientacion_metodologica = CASE
    WHEN JSON_VALID(orientacion_metodologica)
      AND JSON_TYPE(orientacion_metodologica) = 'OBJECT'
        THEN COALESCE(
            JSON_UNQUOTE(JSON_EXTRACT(orientacion_metodologica, '$.orientacionMetodologica')),
            JSON_UNQUOTE(JSON_EXTRACT(orientacion_metodologica, '$.legacy'))
        )
    ELSE orientacion_metodologica
END
WHERE JSON_VALID(orientacion_metodologica)
  AND JSON_TYPE(orientacion_metodologica) = 'OBJECT';

UPDATE Planes_estudio
SET requisitos_permanencia_graduacion = COALESCE(
    JSON_UNQUOTE(JSON_EXTRACT(requisitos_permanencia_graduacion, '$.permanencia.descripcionGeneral')),
    JSON_UNQUOTE(JSON_EXTRACT(requisitos_permanencia_graduacion, '$.descripcionGeneral')),
    JSON_UNQUOTE(JSON_EXTRACT(requisitos_permanencia_graduacion, '$.legacy'))
)
WHERE JSON_VALID(requisitos_permanencia_graduacion)
  AND JSON_TYPE(requisitos_permanencia_graduacion) = 'OBJECT';

UPDATE Planes_estudio
SET politicas_absorcion = COALESCE(
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.planAbsorcion.politicas')),
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.politicas')),
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.legacy'))
    ),
    justificacion_absorcion = COALESCE(
        justificacion_absorcion,
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.planAbsorcion.justificacion')),
        JSON_UNQUOTE(JSON_EXTRACT(politicas_absorcion, '$.justificacion'))
    )
WHERE JSON_VALID(politicas_absorcion)
  AND JSON_TYPE(politicas_absorcion) = 'OBJECT'
  AND NOT EXISTS (
      SELECT 1
      FROM JSON_TABLE(
          politicas_absorcion,
          '$.planAbsorcion.pares[*]' COLUMNS (
              absorbe VARCHAR(500) PATH '$.absorbe' NULL ON EMPTY NULL ON ERROR,
              absorbida VARCHAR(500) PATH '$.absorbida' NULL ON EMPTY NULL ON ERROR
          )
      ) AS par
      WHERE NOT EXISTS (
          SELECT 1
          FROM Asignaturas AS actual
          JOIN Plan_Asignaturas AS incluida
            ON incluida.id_plan = Planes_estudio.id_plan
           AND incluida.id_asignatura = actual.id_asignatura
          JOIN Asignaturas AS equivalente
            ON (par.absorbida REGEXP '^[0-9]+$'
                AND equivalente.id_asignatura = CAST(par.absorbida AS UNSIGNED))
            OR equivalente.codigo_asignatura = TRIM(SUBSTRING_INDEX(par.absorbida, '·', 1))
            OR equivalente.nombre_asignatura = TRIM(par.absorbida)
          WHERE (par.absorbe REGEXP '^[0-9]+$'
                 AND actual.id_asignatura = CAST(par.absorbe AS UNSIGNED))
             OR actual.codigo_asignatura = TRIM(SUBSTRING_INDEX(par.absorbe, '·', 1))
             OR actual.nombre_asignatura = TRIM(par.absorbe)
      )
  );

UPDATE Planes_estudio
SET diagnostico = CASE
    WHEN JSON_LENGTH(JSON_REMOVE(
        diagnostico, '$.objetivosCarrera', '$.perfilIngreso', '$.perfilProfesional',
        '$.tematicaLey'
    )) = 0 THEN NULL
    WHEN JSON_LENGTH(JSON_REMOVE(
        diagnostico, '$.objetivosCarrera', '$.perfilIngreso', '$.perfilProfesional',
        '$.tematicaLey'
    )) = 1
      AND JSON_CONTAINS_PATH(JSON_REMOVE(
        diagnostico, '$.objetivosCarrera', '$.perfilIngreso', '$.perfilProfesional',
        '$.tematicaLey'
    ), 'one', '$.legacy')
        THEN JSON_UNQUOTE(JSON_EXTRACT(diagnostico, '$.legacy'))
    ELSE JSON_REMOVE(
        diagnostico, '$.objetivosCarrera', '$.perfilIngreso', '$.perfilProfesional',
        '$.tematicaLey'
    )
END
WHERE JSON_VALID(diagnostico)
  AND JSON_TYPE(diagnostico) = 'OBJECT';

UPDATE Planes_estudio
SET diagnostico = CASE
    WHEN JSON_LENGTH(JSON_REMOVE(diagnostico, '$.matrizCongruencia')) = 0 THEN NULL
    WHEN JSON_LENGTH(JSON_REMOVE(diagnostico, '$.matrizCongruencia')) = 1
      AND JSON_CONTAINS_PATH(JSON_REMOVE(diagnostico, '$.matrizCongruencia'), 'one', '$.legacy')
        THEN JSON_UNQUOTE(JSON_EXTRACT(diagnostico, '$.legacy'))
    ELSE JSON_REMOVE(diagnostico, '$.matrizCongruencia')
END
WHERE JSON_VALID(diagnostico)
  AND JSON_TYPE(diagnostico) = 'OBJECT'
  AND JSON_CONTAINS_PATH(diagnostico, 'one', '$.matrizCongruencia')
  AND NOT EXISTS (
      SELECT 1
      FROM JSON_TABLE(
          diagnostico,
          '$.matrizCongruencia[*]' COLUMNS (
              texto_objetivo MEDIUMTEXT PATH '$.textoObjetivo' NULL ON EMPTY NULL ON ERROR
          )
      ) AS matriz
      WHERE NOT EXISTS (
          SELECT 1 FROM Objetivos_carrera AS objetivo
          WHERE objetivo.id_plan = Planes_estudio.id_plan
            AND objetivo.tipo_objetivo = 'especifico'
            AND objetivo.descripcion_objetivo = matriz.texto_objetivo
      )
  );

UPDATE Planes_estudio
SET politicas_implementacion = CASE
    WHEN JSON_LENGTH(JSON_REMOVE(
        politicas_implementacion, '$.materiales', '$.evaluacionAprendizajes'
    )) = 0 THEN NULL
    WHEN JSON_LENGTH(JSON_REMOVE(
        politicas_implementacion, '$.materiales', '$.evaluacionAprendizajes'
    )) = 1
      AND JSON_CONTAINS_PATH(JSON_REMOVE(
        politicas_implementacion, '$.materiales', '$.evaluacionAprendizajes'
    ), 'one', '$.legacy')
        THEN JSON_UNQUOTE(JSON_EXTRACT(politicas_implementacion, '$.legacy'))
    ELSE JSON_REMOVE(
        politicas_implementacion, '$.materiales', '$.evaluacionAprendizajes'
    )
END
WHERE JSON_VALID(politicas_implementacion)
  AND JSON_TYPE(politicas_implementacion) = 'OBJECT';

UPDATE Planes_estudio
SET politicas_implementacion = CASE
    WHEN JSON_LENGTH(JSON_REMOVE(politicas_implementacion, '$.programacionActividades')) = 0 THEN NULL
    WHEN JSON_LENGTH(JSON_REMOVE(politicas_implementacion, '$.programacionActividades')) = 1
      AND JSON_CONTAINS_PATH(JSON_REMOVE(politicas_implementacion, '$.programacionActividades'), 'one', '$.legacy')
        THEN JSON_UNQUOTE(JSON_EXTRACT(politicas_implementacion, '$.legacy'))
    ELSE JSON_REMOVE(politicas_implementacion, '$.programacionActividades')
END
WHERE JSON_VALID(politicas_implementacion)
  AND JSON_TYPE(politicas_implementacion) = 'OBJECT'
  AND JSON_CONTAINS_PATH(politicas_implementacion, 'one', '$.programacionActividades')
  AND NOT EXISTS (
      SELECT 1
      FROM JSON_TABLE(
          politicas_implementacion,
          '$.programacionActividades[*]' COLUMNS (
              actividades MEDIUMTEXT PATH '$.actividades' NULL ON EMPTY NULL ON ERROR
          )
      ) AS area
      JOIN JSON_TABLE(
          CASE WHEN JSON_VALID(area.actividades) AND JSON_TYPE(area.actividades) = 'ARRAY'
               THEN area.actividades ELSE JSON_ARRAY() END,
          '$[*]' COLUMNS (
              inicio VARCHAR(10) PATH '$.fechaInicio' NULL ON EMPTY NULL ON ERROR,
              fin VARCHAR(10) PATH '$.fechaFin' NULL ON EMPTY NULL ON ERROR,
              responsable MEDIUMTEXT PATH '$.responsable' NULL ON EMPTY NULL ON ERROR
          )
      ) AS actividad
      WHERE STR_TO_DATE(CONCAT(actividad.inicio, '-01'), '%Y-%m-%d') IS NULL
         OR STR_TO_DATE(CONCAT(actividad.fin, '-01'), '%Y-%m-%d') IS NULL
         OR NULLIF(TRIM(actividad.responsable), '') IS NULL
  );
