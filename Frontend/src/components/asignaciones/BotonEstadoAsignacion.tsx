import React from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import type { AsignacionApi } from '../../services/asignacionesApi';

interface Props {
  asignacion: AsignacionApi;
  deshabilitado?: boolean;
  onDesactivar: (asignacion: AsignacionApi) => void;
  onReactivar: (asignacion: AsignacionApi) => void;
}

/** Elimina (desactiva) la asignación de un usuario, o la reactiva si ya estaba inactiva. */
export const BotonEstadoAsignacion: React.FC<Props> = ({ asignacion, deshabilitado, onDesactivar, onReactivar }) => {
  const activa = asignacion.estado === 'activa';
  const accion = activa ? 'Desactivar asignación' : 'Reactivar asignación';
  return (
    <button
      type="button"
      disabled={deshabilitado}
      onClick={() => (activa ? onDesactivar(asignacion) : onReactivar(asignacion))}
      title={accion}
      aria-label={`${accion} de ${asignacion.nombreUsuario}`}
      className={`transition cursor-pointer p-1 disabled:opacity-50 ${
        activa ? 'text-red-500 hover:text-red-700' : 'text-emerald-600 hover:text-emerald-800'
      }`}
    >
      {activa ? <Trash2 className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
    </button>
  );
};
