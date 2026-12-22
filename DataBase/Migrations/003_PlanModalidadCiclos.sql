USE Gestion_curricular;

ALTER TABLE Planes_estudio
    MODIFY COLUMN modalidad ENUM('presencial','nopresencial','semipresencial','virtual') NOT NULL;

UPDATE Planes_estudio
SET modalidad = 'nopresencial'
WHERE modalidad = 'virtual';

ALTER TABLE Planes_estudio
    MODIFY COLUMN modalidad ENUM('presencial','nopresencial','semipresencial') NOT NULL;
