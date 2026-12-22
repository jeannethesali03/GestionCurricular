USE Gestion_curricular;

ALTER TABLE Sede
    ADD COLUMN direccion VARCHAR(255) NULL AFTER nombre_sede,
    ADD COLUMN telefono VARCHAR(30) NULL AFTER direccion;

ALTER TABLE Facultad
    ADD COLUMN decano VARCHAR(150) NULL AFTER nombre_facultad;

ALTER TABLE Tokens_autenticacion
    MODIFY COLUMN tipo_token ENUM(
        'activacion',
        'invitacion',
        'reset_password',
        'codigo_desactivacion'
    ) NOT NULL,
    ADD COLUMN intentos INT NOT NULL DEFAULT 0 AFTER consumido;
