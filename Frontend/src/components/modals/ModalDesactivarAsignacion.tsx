import React from 'react';
import { ModalConfirmarConCodigo } from './ModalConfirmarConCodigo';
import { asignacionesApi, type AsignacionApi } from '../../services/asignacionesApi';

interface Props {
  asignacion: AsignacionApi;
  onCerrar: () => void;
  onDesactivada: () => void;
}

export const ModalDesactivarAsignacion: React.FC<Props> = ({ asignacion, onCerrar, onDesactivada }) => (
  <ModalConfirmarConCodigo
    titulo="Desactivar asignación"
    descripcion={`${asignacion.nombreUsuario} dejará de tener el acceso otorgado por esta asignación.`}
    elemento={`${asignacion.codigoElemento} · ${asignacion.nombreElemento}`}
    detalleElemento={`Facultad: ${asignacion.nombreFacultad}`}
    pregunta="¿Deseas desactivarla? Te enviaremos un código a tu correo para confirmar. Podrás reactivarla después."
    validez="10 minutos"
    solicitarCodigo={() => asignacionesApi.solicitarCodigoDesactivacion(asignacion.tipo, asignacion.idAsignacion)}
    confirmar={(codigo) => asignacionesApi.desactivar(asignacion.tipo, asignacion.idAsignacion, codigo)}
    onCerrar={onCerrar}
    onConfirmado={onDesactivada}
  />
);
