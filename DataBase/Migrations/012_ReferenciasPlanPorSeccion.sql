USE Gestion_curricular;

-- Cada cita pertenece a la sección del plan donde se escribió el fragmento.
ALTER TABLE Referencias_bibliograficas_plan
    ADD COLUMN seccion VARCHAR(50) NOT NULL AFTER id_plan;
