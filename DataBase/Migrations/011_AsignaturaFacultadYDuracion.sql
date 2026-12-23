USE Gestion_curricular;

-- La asignatura pertenece a una facultad; ya no depende de una carrera.
ALTER TABLE Asignaturas
    ADD COLUMN id_facultad INT NULL AFTER id_asignatura,
    ADD CONSTRAINT fk_asignaturas_facultad FOREIGN KEY (id_facultad)
        REFERENCES Facultad(id_facultad),
    -- Horas con minutos: 1.50 equivale a 1:30.
    MODIFY COLUMN duracion_hora_clase DECIMAL(5,2) NOT NULL;

-- Las asignaturas existentes toman la facultad de su primera carrera vinculada.
UPDATE Asignaturas AS asignatura
JOIN (
    SELECT id_asignatura, MIN(id_asignatura_carrera) AS id_relacion
    FROM Asignatura_carrera
    GROUP BY id_asignatura
) AS primera ON primera.id_asignatura = asignatura.id_asignatura
JOIN Asignatura_carrera AS relacion
    ON relacion.id_asignatura_carrera = primera.id_relacion
JOIN Carreras AS carrera ON carrera.id_carrera = relacion.id_carrera
SET asignatura.id_facultad = carrera.id_facultad
WHERE asignatura.id_facultad IS NULL;
