USE Gestion_curricular;

DROP TABLE IF EXISTS Restauraciones_jerarquia;

ALTER TABLE Facultad
    ADD CONSTRAINT uq_facultad_sede_nombre
        UNIQUE (id_sede, nombre_facultad);

ALTER TABLE Carreras
    ADD CONSTRAINT uq_carrera_facultad_nombre
        UNIQUE (id_facultad, nombre_carrera);
