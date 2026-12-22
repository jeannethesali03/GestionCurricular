USE Gestion_curricular;

CREATE TABLE IF NOT EXISTS Materiales_didacticos_imagenes (
    id_material_didactico_imagen INT AUTO_INCREMENT NOT NULL,
    id_materiales_didacticos INT NOT NULL,
    imagen MEDIUMTEXT NOT NULL,
    nombre VARCHAR(255),
    tamano VARCHAR(50),
    PRIMARY KEY (id_material_didactico_imagen),
    FOREIGN KEY (id_materiales_didacticos)
        REFERENCES Materiales_didacticos(id_materiales_didacticos)
) ENGINE=InnoDB;

UPDATE Materiales_didacticos AS material
JOIN (
    SELECT id_materiales_didacticos, imagen
    FROM (
        SELECT id_materiales_didacticos,
               imagen,
               ROW_NUMBER() OVER (
                   PARTITION BY id_materiales_didacticos
                   ORDER BY id_material_didactico_imagen
               ) AS prioridad
        FROM Materiales_didacticos_imagenes
        WHERE imagen IS NOT NULL AND imagen <> ''
    ) AS imagenes_ordenadas
    WHERE prioridad = 1
) AS existente
    ON existente.id_materiales_didacticos = material.id_materiales_didacticos
SET material.imagen = CASE
    WHEN material.imagen IS NULL OR material.imagen = '' THEN existente.imagen
    ELSE material.imagen
END;

UPDATE Materiales_didacticos
SET imagen = CASE
    WHEN JSON_VALID(imagen) AND JSON_TYPE(imagen) = 'ARRAY' THEN
        CASE
            WHEN JSON_LENGTH(imagen) = 0 THEN NULL
            WHEN JSON_TYPE(JSON_EXTRACT(imagen, '$[0]')) = 'STRING'
                THEN JSON_UNQUOTE(JSON_EXTRACT(imagen, '$[0]'))
            ELSE JSON_UNQUOTE(JSON_EXTRACT(imagen, '$[0].url'))
        END
    WHEN JSON_VALID(imagen) AND JSON_TYPE(imagen) = 'OBJECT'
        THEN JSON_UNQUOTE(JSON_EXTRACT(imagen, '$.url'))
    WHEN JSON_VALID(imagen) AND JSON_TYPE(imagen) = 'STRING'
        THEN JSON_UNQUOTE(imagen)
    WHEN JSON_VALID(imagen) AND JSON_TYPE(imagen) = 'NULL'
        THEN NULL
    ELSE imagen
END
WHERE imagen IS NOT NULL AND imagen <> '';

DROP TABLE IF EXISTS Materiales_didacticos_imagenes;
