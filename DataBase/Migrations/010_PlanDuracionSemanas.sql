USE Gestion_curricular;

ALTER TABLE Planes_estudio
    ADD COLUMN duracion_semanas VARCHAR(50) NULL AFTER ciclo_fin;
