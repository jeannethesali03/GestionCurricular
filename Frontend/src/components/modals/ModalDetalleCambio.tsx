import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { registroCambiosApi, type RegistroCambioApi } from '../../services/registroCambiosApi';
import { formatearFecha, formatearHora } from '../../utils/fecha';
import { EtiquetaTipoCambio } from '../auditoria/EtiquetaTipoCambio';

interface Props {
  /** Fila del listado: trae los contenidos recortados mientras llega el detalle completo. */
  registro: RegistroCambioApi;
  onCerrar: () => void;
}

export const ModalDetalleCambio: React.FC<Props> = ({ registro, onCerrar }) => {
  const [completo, setCompleto] = useState<RegistroCambioApi | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    registroCambiosApi.obtener(registro.idRegistroCambio)
      .then((dato) => { if (vigente) setCompleto(dato); })
      .catch((causa: unknown) => {
        if (vigente) setError(causa instanceof Error ? causa.message : 'No se pudo cargar el detalle.');
      });
    return () => { vigente = false; };
  }, [registro.idRegistroCambio]);

  useEffect(() => {
    const cerrarConEscape = (evento: KeyboardEvent) => { if (evento.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', cerrarConEscape);
    return () => window.removeEventListener('keydown', cerrarConEscape);
  }, [onCerrar]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-detalle-cambio"
        className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-white rounded-2xl border border-gray-200 p-6 shadow-xl gap-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <EtiquetaTipoCambio tipo={registro.tipoCambio} />
            <h3 id="titulo-detalle-cambio" className="text-base font-bold text-[#050758] break-words">
              {registro.tituloCambio}
            </h3>
            <p className="text-xs text-gray-500">
              <span className="font-bold text-gray-800">{registro.nombreUsuario}</span>
              {' '}({registro.correoUsuario}) · {formatearFecha(registro.fechaHora)}, {formatearHora(registro.fechaHora)}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            autoFocus
            className="text-gray-400 hover:text-gray-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error ? (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
            <p className="text-xs font-bold">{error}</p>
          </div>
        ) : !completo ? (
          <p className="text-xs text-gray-500">Cargando detalle...</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-h-0 overflow-y-auto">
            <section className="border border-gray-200/80 rounded-xl p-4 space-y-2">
              <h4 className="text-xs font-bold text-gray-900">Cambio nuevo</h4>
              <p className="text-xs text-gray-700 whitespace-pre-wrap break-words">{completo.datoNuevo}</p>
            </section>
            <section className="border border-gray-200/80 bg-gray-50 rounded-xl p-4 space-y-2">
              <h4 className="text-xs font-bold text-gray-900">Contenido anterior</h4>
              <p className="text-xs text-gray-600 whitespace-pre-wrap break-words">{completo.datoAnterior}</p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
