import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save, X, Trash2, Plus } from 'lucide-react';
import { planesApi } from '../../services/planesApi';

interface ReferenciaItem {
  id: string;
  fragmento: string;
  cita: string;
  // Es false si el texto de la sección cambió y ya no contiene el fragmento guardado.
  encontrado: boolean;
}

interface ModalReferenciaProps {
  isOpen: boolean;
  onClose: () => void;
  planId: number;
  seccion: string;
}

let siguienteId = 1;

const nuevaReferencia = (fragmento = '', cita = '', encontrado = true): ReferenciaItem => ({
  id: String(siguienteId++),
  fragmento,
  cita,
  encontrado,
});

export const ModalReferencia: React.FC<ModalReferenciaProps> = ({ isOpen, onClose, planId, seccion }) => {
  // Es null hasta cargar lo guardado. Se conserva al cerrar, para poder salir a copiar un fragmento.
  const [referencias, setReferencias] = useState<ReferenciaItem[] | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [guardadoExitoso, setGuardadoExitoso] = useState(false);
  const pendienteDeCargar = isOpen && referencias === null;

  useEffect(() => {
    if (!pendienteDeCargar) return;
    let vigente = true;
    planesApi.obtenerReferencias(planId, seccion)
      .then((guardadas) => {
        if (!vigente) return;
        setError('');
        setReferencias(guardadas.length > 0
          ? guardadas.map((item) => nuevaReferencia(item.fragmento, item.cita, item.encontrado))
          : [nuevaReferencia()]);
      })
      .catch((causa: unknown) => {
        if (vigente) setError(causa instanceof Error ? causa.message : 'No se pudieron cargar las referencias.');
      });
    return () => { vigente = false; };
  }, [pendienteDeCargar, planId, seccion]);

  if (!isOpen) return null;

  const handleAgregar = () => setReferencias([...(referencias ?? []), nuevaReferencia()]);

  const handleEliminar = (id: string) =>
    setReferencias((referencias ?? []).filter((item) => item.id !== id));

  const handleCambiar = (id: string, campo: 'fragmento' | 'cita', valor: string) =>
    setReferencias((referencias ?? []).map((item) => (item.id === id
      ? { ...item, [campo]: valor, encontrado: campo === 'fragmento' || item.encontrado }
      : item)));

  const handleGuardar = async () => {
    if (!referencias) return;
    const conContenido = referencias.filter((item) => item.fragmento.trim() || item.cita.trim());
    if (conContenido.some((item) => !item.fragmento.trim() || !item.cita.trim())) {
      setError('Completa el fragmento del texto y la cita en cada referencia.');
      return;
    }

    // Sin las vacías, el número que indica un error coincide con el de la pantalla.
    setReferencias(conContenido.length > 0 ? conContenido : [nuevaReferencia()]);
    setError('');
    setGuardando(true);
    try {
      await planesApi.actualizarReferencias(
        planId,
        seccion,
        conContenido.map(({ fragmento, cita }) => ({ fragmento: fragmento.trim(), cita: cita.trim() })),
      );
      setGuardadoExitoso(true);
      setTimeout(() => {
        setGuardadoExitoso(false);
        onClose();
      }, 1200);
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No se pudieron guardar las referencias.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl border border-gray-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        
        {/* Cabecera del Modal */}
        <div className="flex items-center justify-between px-8 py-6 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-bold text-[#050758]">Referencias bibliográficas</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Agregue referencias a los textos que ha utilizado en esta sección
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido del Modal */}
        <div className="p-8 overflow-y-auto space-y-6 bg-gray-50/50 flex-1">
          {pendienteDeCargar && !error && (
            <p className="text-xs text-gray-500">Cargando referencias...</p>
          )}

          {/* Lista de Referencias */}
          {referencias?.map((ref, index) => (
            <div
              key={ref.id}
              className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4 relative"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#050758]">
                  <span className="w-2 h-2 rounded-full bg-[#050758]" />
                  Referencia {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() => handleEliminar(ref.id)}
                  className="text-gray-400 hover:text-red-600 transition p-1 cursor-pointer"
                  title="Eliminar referencia"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Fragmento del texto asociado */}
              <div className="border border-gray-200 rounded-xl p-3 bg-gray-50/50">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  Fragmento del texto asociado tal como ha sido escrito
                </label>
                <textarea
                  rows={2}
                  value={ref.fragmento}
                  onChange={(e) => handleCambiar(ref.id, 'fragmento', e.target.value)}
                  placeholder="Escriba o pegue el fragmento..."
                  className="w-full text-xs text-gray-800 bg-transparent focus:outline-none resize-none leading-relaxed"
                />
                {!ref.encontrado && (
                  <p role="alert" className="text-xs font-bold text-red-700 mt-1">
                    Este fragmento ya no está escrito en la sección. Corríjalo o elimine la referencia.
                  </p>
                )}
              </div>

              {/* Ingresar Cita */}
              <div className="border border-gray-200 rounded-xl p-3 bg-white">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                  Ingresar Cita
                </label>
                <input
                  type="text"
                  value={ref.cita}
                  onChange={(e) => handleCambiar(ref.id, 'cita', e.target.value)}
                  placeholder="Ej. Gaviria, T. (2021). El futuro del trabajo..."
                  className="w-full text-xs text-gray-800 bg-transparent focus:outline-none"
                />
              </div>
            </div>
          ))}

          {/* Botón Agregar Referencia */}
          <div>
            <button
              type="button"
              onClick={handleAgregar}
              disabled={!referencias}
              className="inline-flex items-center gap-2 bg-white border border-gray-300 hover:border-[#050758] text-[#050758] text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Agregar referencia
            </button>
          </div>
        </div>

        {/* Pie del Modal */}
        <div className="px-8 py-5 border-t border-gray-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-gray-400">
            {guardadoExitoso ? (
              <span className="inline-flex items-center gap-1.5 text-[#2D5A1E] font-bold bg-[#8CB83C]/20 px-3 py-1.5 rounded-lg transition-all">
                <CheckCircle2 className="w-4 h-4 text-[#4C8C23]" />
                ¡Referencias guardadas con éxito!
              </span>
            ) : error ? (
              <span role="alert" className="font-bold text-red-700">{error}</span>
            ) : (
              'Cambios sin guardar · visibles en esta versión de trabajo'
            )}
          </p>

          <button
            type="button"
            onClick={() => void handleGuardar()}
            disabled={!referencias || guardando || guardadoExitoso}
            className="inline-flex items-center gap-2 bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-6 py-3 rounded-xl shadow-sm transition cursor-pointer w-full sm:w-auto justify-center disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        </div>

      </div>
    </div>
  );
};