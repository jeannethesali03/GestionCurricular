USE Gestion_curricular;

-- Una asignación puede desactivarse sin perder su registro, y cada usuario
-- recibe un mismo plan o asignatura una sola vez.
DELETE repetida
FROM Usuarios_participantes_plan AS repetida
JOIN Usuarios_participantes_plan AS original
    ON original.id_plan = repetida.id_plan
    AND original.id_usuario = repetida.id_usuario
    AND original.id_usuario_participante_plan < repetida.id_usuario_participante_plan;

ALTER TABLE Usuarios_participantes_plan
    ADD COLUMN estado_registro ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo',
    ADD CONSTRAINT uq_participante_plan UNIQUE (id_plan, id_usuario);

DELETE repetida
FROM Usuarios_participantes_asignatura AS repetida
JOIN Usuarios_participantes_asignatura AS original
    ON original.id_asignatura = repetida.id_asignatura
    AND original.id_usuario = repetida.id_usuario
    AND original.id_usuario_participante_asignatura < repetida.id_usuario_participante_asignatura;

ALTER TABLE Usuarios_participantes_asignatura
    ADD COLUMN estado_registro ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo',
    ADD CONSTRAINT uq_participante_asignatura UNIQUE (id_asignatura, id_usuario);
