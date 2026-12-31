import React, { useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { ContenidoReporte, Tipografia } from '../../reportes/bloques';
import type { FormatoReporte } from '../../reportes/imprimir';

const FUENTES: Record<Tipografia, string> = {
  Arial: 'Arial, Helvetica, sans-serif',
  'Times New Roman': '"Times New Roman", Times, serif',
};

// La página en pantalla no tiene el formato oficial: el reporte se imprime solo desde el botón.
const IMPRESION_DE_PANTALLA = `
@media print {
  body * { display: none !important; }
  body::before { content: "Usa el botón Imprimir de esta página para obtener el reporte con el formato oficial."; }
}`;

const FORMATOS: { valor: FormatoReporte; nombre: string; accion: string; ayuda: string }[] = [
  { valor: 'word', nombre: 'Word', accion: 'Descargar Word', ayuda: 'Se descargará un documento .docx listo para abrir, editar o imprimir en Word.' },
  { valor: 'pdf', nombre: 'PDF', accion: 'Continuar', ayuda: 'Se abrirá la ventana de impresión: elige «Guardar como PDF» o tu impresora.' },
];

const estiloOpcion = (elegida: boolean) =>
  `px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer border ${
    elegida
      ? 'border-[#050758] text-[#050758] bg-[#050758]/5'
      : 'border-gray-200 text-gray-600 hover:bg-gray-50'
  }`;

interface Props {
  /** Reúne el contenido del reporte al momento de imprimir. */
  prepararReporte: (fecha: Date) => Promise<ContenidoReporte>;
  onSalir: () => void;
  /** Si se indica, el botón de imprimir queda deshabilitado y se muestra este motivo. */
  motivoBloqueo?: string;
}

/** Botones de salir e imprimir al pie de un documento, con la elección del tipo de letra. */
export const AccionesDocumento: React.FC<Props> = ({ prepararReporte, onSalir, motivoBloqueo }) => {
  const [modalAbierto, setModalAbierto] = useState(false);
  const [tipografia, setTipografia] = useState<Tipografia>('Arial');
  const [formato, setFormato] = useState<FormatoReporte>('word');
  const [preparando, setPreparando] = useState(false);
  const [error, setError] = useState('');

  const elegido = FORMATOS.find(({ valor }) => valor === formato) ?? FORMATOS[0];

  const abrirModal = () => {
    setError('');
    setModalAbierto(true);
  };

  const imprimir = async () => {
    setError('');
    setPreparando(true);
    try {
      const fecha = new Date();
      const contenido = await prepararReporte(fecha);
      const { generarReporte } = await import('../../reportes/imprimir');
      await generarReporte(contenido, tipografia, formato, fecha);
      setModalAbierto(false);
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No se pudo preparar el reporte.');
    } finally {
      setPreparando(false);
    }
  };

  return (
    <>
      <style>{IMPRESION_DE_PANTALLA}</style>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {motivoBloqueo && (
          <p id="motivo-impresion" className="text-xs text-gray-500 mr-auto">{motivoBloqueo}</p>
        )}
        <button
          type="button"
          onClick={onSalir}
          className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold px-5 py-3 rounded-xl shadow-sm transition cursor-pointer"
        >
          Salir
        </button>
        <button
          type="button"
          disabled={Boolean(motivoBloqueo)}
          aria-describedby={motivoBloqueo ? 'motivo-impresion' : undefined}
          onClick={abrirModal}
          className="inline-flex items-center gap-2 bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-6 py-3 rounded-xl shadow-sm transition cursor-pointer disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:cursor-not-allowed"
        >
          <Printer className="w-4 h-4" />
          Imprimir
        </button>
      </div>

      {modalAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="imprimir-titulo"
            className="w-full max-w-md bg-white rounded-2xl border border-gray-200 p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="imprimir-titulo" className="text-base font-bold text-[#050758]">Imprimir reporte</h3>
                <p className="text-xs text-gray-500 mt-1">Elige el formato y el tipo de letra.</p>
              </div>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                aria-label="Cerrar"
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div role="group" aria-label="Formato" className="grid grid-cols-2 gap-3">
              {FORMATOS.map(({ valor, nombre }) => (
                <button
                  key={valor}
                  type="button"
                  aria-pressed={formato === valor}
                  onClick={() => setFormato(valor)}
                  className={estiloOpcion(formato === valor)}
                >
                  {nombre}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500">{elegido.ayuda}</p>
            <div role="group" aria-label="Tipo de letra" className="grid grid-cols-2 gap-3">
              {(Object.keys(FUENTES) as Tipografia[]).map((opcion) => (
                <button
                  key={opcion}
                  type="button"
                  aria-pressed={tipografia === opcion}
                  onClick={() => setTipografia(opcion)}
                  style={{ fontFamily: FUENTES[opcion] }}
                  className={estiloOpcion(tipografia === opcion)}
                >
                  {opcion}
                </button>
              ))}
            </div>
            {error && <p role="alert" className="text-xs font-bold text-red-700">{error}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={preparando}
                onClick={() => setModalAbierto(false)}
                className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold px-5 py-3 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={preparando}
                onClick={() => void imprimir()}
                className="bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-5 py-3 rounded-xl cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              >
                {preparando ? 'Preparando...' : elegido.accion}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
