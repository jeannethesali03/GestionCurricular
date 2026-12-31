import React from 'react';

const COLORES: Record<string, string> = {
  'Inserción': 'bg-emerald-50 text-emerald-700',
  'Edición': 'bg-[#F2F4FB] text-[#050758]',
  'Eliminación': 'bg-red-50 text-red-700',
  'Desactivación': 'bg-amber-50 text-amber-800',
  'Reactivación': 'bg-sky-50 text-sky-700',
};

export const EtiquetaTipoCambio: React.FC<{ tipo: string | null }> = ({ tipo }) => (
  <span className={`inline-block rounded-lg px-2.5 py-1 text-[11px] font-bold ${COLORES[tipo ?? ''] ?? 'bg-gray-100 text-gray-700'}`}>
    {tipo ?? 'Sin tipo'}
  </span>
);
