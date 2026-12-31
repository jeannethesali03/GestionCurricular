import React, { useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';

export interface OpcionAsignacion {
  id: number;
  texto: string;
  busqueda: string;
}

interface Props {
  etiquetaBusqueda: string;
  placeholder: string;
  etiquetaSeleccion: string;
  etiquetaSeleccionados: string;
  mensajeVacio: string;
  opciones: OpcionAsignacion[];
  seleccionados: number[];
  onCambiar: (ids: number[]) => void;
  deshabilitado?: boolean;
  /** Buscador, lista y botón en una sola fila (secciones de ancho completo). */
  enFila?: boolean;
}

export const SelectorAsignacion: React.FC<Props> = ({
  etiquetaBusqueda,
  placeholder,
  etiquetaSeleccion,
  etiquetaSeleccionados,
  mensajeVacio,
  opciones,
  seleccionados,
  onCambiar,
  deshabilitado = false,
  enFila = false,
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [temporal, setTemporal] = useState('');

  const texto = busqueda.toLowerCase().trim();
  const disponibles = opciones.filter((opcion) =>
    !seleccionados.includes(opcion.id) && opcion.busqueda.toLowerCase().includes(texto));
  // La opción elegida deja de ser válida si el buscador o la facultad ya no la incluyen.
  const elegida = disponibles.find((opcion) => String(opcion.id) === temporal);

  const agregar = () => {
    if (!elegida) return;
    onCambiar([...seleccionados, elegida.id]);
    setTemporal('');
    setBusqueda('');
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
        <label className={`block space-y-1.5 ${enFila ? 'md:col-span-5' : 'md:col-span-12'}`}>
          <span className="block text-xs font-bold text-gray-700">{etiquetaBusqueda}</span>
          <span className="block relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              placeholder={placeholder}
              value={busqueda}
              disabled={deshabilitado}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
              className="w-full bg-white border border-gray-200 focus:border-[#050758] rounded-xl pl-10 pr-4 py-3 text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none transition disabled:bg-gray-50"
            />
          </span>
        </label>

        <label className={`block space-y-1.5 min-w-0 ${enFila ? 'md:col-span-5' : 'md:col-span-8'}`}>
          <span className="block text-xs font-bold text-gray-700">{etiquetaSeleccion}</span>
          <select
            value={elegida ? temporal : ''}
            disabled={deshabilitado}
            onChange={(e) => setTemporal(e.target.value)}
            className="w-full bg-white border border-gray-300 focus:border-[#050758] rounded-xl px-4 py-3 text-xs text-gray-800 font-medium focus:outline-none transition cursor-pointer disabled:bg-gray-50 disabled:cursor-not-allowed"
          >
            <option value="">
              {disponibles.length === 0 ? '-- Sin opciones disponibles --' : '-- Selecciona una opción --'}
            </option>
            {disponibles.map((opcion) => (
              <option key={opcion.id} value={opcion.id}>{opcion.texto}</option>
            ))}
          </select>
        </label>

        <div className={enFila ? 'md:col-span-2' : 'md:col-span-4'}>
          <button
            type="button"
            onClick={agregar}
            disabled={!elegida}
            className={`w-full flex items-center justify-center gap-1.5 text-xs font-bold px-4 py-3 rounded-xl shadow-sm transition ${
              elegida
                ? 'bg-[#050758] hover:bg-[#090c7a] text-white cursor-pointer'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
          >
            <Plus className="w-4 h-4" />
            Agregar
          </button>
        </div>
      </div>

      <div className="pt-3 border-t border-gray-100 space-y-2">
        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
          {etiquetaSeleccionados} ({seleccionados.length})
        </span>
        <div className="flex flex-wrap gap-2">
          {opciones.filter((opcion) => seleccionados.includes(opcion.id)).map((opcion) => (
            <div
              key={opcion.id}
              className="inline-flex items-center gap-2 bg-[#050758]/5 border border-[#050758]/20 px-3 py-1.5 rounded-xl text-xs font-medium text-[#050758]"
            >
              <span>{opcion.texto}</span>
              <button
                type="button"
                onClick={() => onCambiar(seleccionados.filter((id) => id !== opcion.id))}
                className="text-gray-400 hover:text-red-600 transition cursor-pointer"
                title="Quitar de la selección"
                aria-label={`Quitar ${opcion.texto}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {seleccionados.length === 0 && (
            <p className="text-xs text-gray-400 italic">{mensajeVacio}</p>
          )}
        </div>
      </div>
    </div>
  );
};
