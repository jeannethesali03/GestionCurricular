import React from 'react';
import type { AsignaturaApi } from '../../services/asignaturasApi';

interface Props {
  busqueda: string;
  opciones: AsignaturaApi[];
  onSeleccionar: (idAsignatura: string) => void;
}

const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

// Un <select> nativo no se despliega al escribir, por eso las coincidencias se muestran bajo el buscador.
export const ResultadosPrerrequisito: React.FC<Props> = ({ busqueda, opciones, onSeleccionar }) => {
  const texto = normalizar(busqueda.trim());
  if (!texto) return null;

  const coincidencias = opciones.filter((item) =>
    normalizar(`${item.codigoAsignatura} ${item.nombreAsignatura} ${item.nombreFacultad ?? ''}`)
      .includes(texto));

  return (
    <ul
      aria-label="Resultados de la búsqueda"
      className="absolute left-0 right-0 top-full z-20 mt-1 max-h-52 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg py-1"
    >
      {coincidencias.length === 0 ? (
        <li className="px-4 py-2.5 text-xs text-gray-400">No hay asignaturas que coincidan con la búsqueda.</li>
      ) : (
        coincidencias.map((item) => (
          <li key={item.idAsignatura}>
            <button
              type="button"
              onClick={() => onSeleccionar(String(item.idAsignatura))}
              className="w-full text-left px-4 py-2.5 text-xs font-medium text-gray-800 hover:bg-[#F2F4FB] focus:bg-[#F2F4FB] focus:outline-none transition cursor-pointer"
            >
              {item.codigoAsignatura} · {item.nombreAsignatura} ({item.nombreFacultad || 'Sin facultad'})
            </button>
          </li>
        ))
      )}
    </ul>
  );
};
