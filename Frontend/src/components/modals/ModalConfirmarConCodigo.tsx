import React, { useState } from 'react';
import { X } from 'lucide-react';

interface Props {
  titulo: string;
  descripcion: string;
  /** Qué se va a desactivar. */
  elemento: string;
  detalleElemento: string;
  pregunta: string;
  /** Cuánto dura el código, p. ej. "10 minutos". */
  validez: string;
  solicitarCodigo: () => Promise<void>;
  confirmar: (codigo: string) => Promise<void>;
  onCerrar: () => void;
  onConfirmado: () => void;
}

/** Desactivación confirmada con un código de un solo uso enviado al correo de quien la pide. */
export const ModalConfirmarConCodigo: React.FC<Props> = ({
  titulo, descripcion, elemento, detalleElemento, pregunta, validez,
  solicitarCodigo, confirmar, onCerrar, onConfirmado,
}) => {
  const [codigo, setCodigo] = useState('');
  const [mensajeCodigo, setMensajeCodigo] = useState('');
  const [error, setError] = useState('');
  const [procesando, setProcesando] = useState(false);

  const pedirCodigo = async () => {
    setError('');
    setProcesando(true);
    try {
      await solicitarCodigo();
      setMensajeCodigo(`Se envió un código de 6 dígitos a tu correo. Vence en ${validez}.`);
    } catch (causa) {
      if (causa instanceof Error && 'status' in causa && causa.status === 429) {
        // El código anterior sigue vigente: se puede usar aunque se haya cerrado esta ventana.
        setMensajeCodigo(causa.message);
      } else {
        setError(causa instanceof Error ? causa.message : 'No se pudo enviar el código.');
      }
    } finally {
      setProcesando(false);
    }
  };

  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (codigo.length !== 6) return;
    setError('');
    setProcesando(true);
    try {
      await confirmar(codigo);
      onConfirmado();
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No se pudo completar la desactivación.');
      setProcesando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form
        onSubmit={enviar}
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-confirmar-codigo"
        className="w-full max-w-md bg-white rounded-2xl border border-gray-200 p-6 shadow-xl space-y-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="titulo-confirmar-codigo" className="text-base font-bold text-[#050758]">
              {titulo}
            </h3>
            <p className="text-xs text-gray-500 mt-1">
              {descripcion}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            disabled={procesando}
            aria-label="Cerrar"
            className="text-gray-400 hover:text-gray-700 disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-gray-50 border border-gray-200/80 rounded-xl p-4 space-y-1">
          <p className="text-xs font-bold text-gray-900">
            {elemento}
          </p>
          <p className="text-[11px] text-gray-500">{detalleElemento}</p>
        </div>

        {mensajeCodigo ? (
          <>
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3">
              <p className="text-xs font-bold">{mensajeCodigo}</p>
            </div>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-gray-700">Código de 6 dígitos</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={codigo}
                onChange={(event) => setCodigo(event.target.value.replace(/\D/g, ''))}
                className="w-full border border-gray-200 focus:border-[#050758] rounded-xl px-4 py-3 text-xs tracking-[0.3em] focus:outline-none"
              />
            </label>
          </>
        ) : (
          <p className="text-sm text-gray-600">
            {pregunta}
          </p>
        )}

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
            <p className="text-xs font-bold">{error}</p>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCerrar}
            disabled={procesando}
            className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold px-5 py-3 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            Cancelar
          </button>
          {mensajeCodigo ? (
            <button
              type="submit"
              disabled={procesando || codigo.length !== 6}
              className="bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-5 py-3 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {procesando ? 'Desactivando...' : 'Confirmar desactivación'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void pedirCodigo()}
              disabled={procesando}
              className="bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-5 py-3 rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {procesando ? 'Enviando código...' : 'Enviar código'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
