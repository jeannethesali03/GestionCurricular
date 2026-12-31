USE Gestion_curricular;

-- Cada registro conserva el contenido nuevo (detalle_cambio) y el que había antes.
-- El título incluye sección, plan o asignatura, facultad y sede, por eso necesita más espacio.
ALTER TABLE Registro_cambios
    MODIFY COLUMN titulo_cambio VARCHAR(1000) NOT NULL,
    ADD COLUMN dato_anterior MEDIUMTEXT NULL AFTER detalle_cambio;
