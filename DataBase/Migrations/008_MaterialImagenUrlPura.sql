USE Gestion_curricular;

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
