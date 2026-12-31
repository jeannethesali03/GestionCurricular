import React from 'react';
import { Users } from 'lucide-react';
import type { AsignacionApi } from '../../services/asignacionesApi';

interface Props {
  asignacion: AsignacionApi;
  /** Acciones junto al estado, donde no hay una columna propia para ellas. */
  children?: React.ReactNode;
}

/** Usuario vinculado a un plan o asignatura, con su estado. */
export const UsuarioAsignado: React.FC<Props> = ({ asignacion, children }) => {
  const activa = asignacion.estado === 'activa';
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={`flex items-center gap-1.5 font-medium min-w-0 ${activa ? 'text-gray-700' : 'text-gray-400'}`}>
        <Users className="w-3.5 h-3.5 text-[#050758]/60 shrink-0" />
        <span className="truncate" title={asignacion.correo}>{asignacion.nombreUsuario}</span>
        {asignacion.rol === 'ADMINISTRADOR' && (
          <span className="text-[10px] font-semibold text-[#050758] bg-[#050758]/10 px-1.5 py-0.5 rounded">Admin</span>
        )}
      </span>
      <span className="flex items-center gap-2 shrink-0">
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${activa ? 'text-emerald-700' : 'text-gray-400'}`}>
          <span className={`w-2 h-2 rounded-full ${activa ? 'bg-emerald-600' : 'bg-gray-300'}`} />
          {activa ? 'Activa' : 'Inactiva'}
        </span>
        {children}
      </span>
    </div>
  );
};
