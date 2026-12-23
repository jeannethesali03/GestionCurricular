import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ModalAlertaSalida } from '../../components/modals/ModalAlertaSalida';
import { asignaturasApi } from '../../services/asignaturasApi';
import { useAsignaturaDetalle } from '../../hooks/useAsignaturaDetalle';

export const EstrategiaMetodologica: React.FC = () => {
  const { asignaturaId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { detalle, cargando, error: errorCarga } = useAsignaturaDetalle();

  const [estrategia, setEstrategia] = useState('');
  const [guardadoExitoso, setGuardadoExitoso] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Hydrate the editor from the persisted strategy.
    if (detalle) setEstrategia(detalle.asignatura.estrategiaMetodologica ?? '');
  }, [detalle]);

  // Estados para el modal de confirmación de salida
  const [modalSalidaAbierto, setModalSalidaAbierto] = useState(false);
  const [rutaDestinoPendiente, setRutaDestinoPendiente] = useState<string | null>(null);

  if (!user) return null;

  const intentarSalir = (destino: string) => {
    setRutaDestinoPendiente(destino);
    setModalSalidaAbierto(true);
  };

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detalle || !user) return;
    setErrorGuardado('');
    setGuardando(true);
    try {
      await asignaturasApi.actualizarEstrategia(Number(asignaturaId), estrategia);
      setGuardadoExitoso(true);
      setTimeout(() => setGuardadoExitoso(false), 4000);
    } catch (error) {
      setErrorGuardado(error instanceof Error ? error.message : 'No se pudo guardar la estrategia.');
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) return <p className="text-xs text-gray-500">Cargando estrategia metodológica...</p>;
  if (errorCarga || !detalle) return (
    <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
      <p className="text-xs font-bold">{errorCarga || 'No se encontró la asignatura.'}</p>
    </div>
  );
  if (detalle.estado === 'inactivo') return <p className="text-xs font-semibold text-gray-600">La asignatura está desactivada y no se puede editar.</p>;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12 relative">
      {/* Encabezado y Botón Volver */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-[#050758] tracking-tight">
            Estrategia metodológica
          </h2>
          <p className="text-xs text-gray-500 mt-1 font-medium">
            {detalle.asignatura.nombreAsignatura} · {detalle.asignatura.codigoAsignatura}{detalle.asignatura.nombreCarrera ? ` · ${detalle.asignatura.nombreCarrera}` : ''} · {detalle.asignatura.nombreFacultad || ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => intentarSalir(`/asignaturas/${asignaturaId || 'PRG101'}`)}
          className="inline-flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-[#050758] text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer self-start sm:self-auto"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al programa
        </button>
      </div>

      {/* Estado del Documento / Metadatos */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 font-medium">
        <span className="inline-flex items-center gap-1.5 text-gray-700">
          <span className="w-2 h-2 rounded-full bg-emerald-600" />
          Activa
        </span>
        <span>·</span>
        <span>{detalle.planes[0] ? `${detalle.planes[0].cicloInicio} - ${detalle.planes[0].cicloFin}` : 'Sin plan vinculado'}</span>
        <span>·</span>
        <span>Edición de programa académico</span>
        <span>·</span>
        <span>{user.nombre} · Tu sesión</span>
      </div>
      {errorGuardado && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
          <p className="text-xs font-bold">{errorGuardado}</p>
        </div>
      )}

      {/* Contenedor Principal */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-6">
        <div>
          <h3 className="text-base font-bold text-gray-900">Estrategia metodológica</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Metodología de enseñanza, aprendizaje activo y entornos de laboratorio.
          </p>
        </div>

        <form onSubmit={handleGuardar} className="space-y-6">
          <div className="border border-gray-200 rounded-xl p-4 bg-white focus-within:border-[#050758] transition">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">
              Estrategia metodológica *
            </label>
            <textarea
              rows={12}
              value={estrategia}
              onChange={(e) => setEstrategia(e.target.value)}
              placeholder="Escribe acá la estrategia metodológica..."
              className="w-full text-xs text-gray-800 bg-transparent focus:outline-none resize-y leading-relaxed placeholder:text-gray-400"
            />
            <div className="text-right text-[10px] text-gray-400 mt-2">
              {estrategia.length} caracteres
            </div>
          </div>

          {/* Pie de Formulario: Mensaje de éxito, Botón Salir y Botón Guardar */}
          <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-gray-400">
              {guardadoExitoso ? (
                <span className="inline-flex items-center gap-1.5 text-[#2D5A1E] font-bold bg-[#8CB83C]/20 px-3 py-1.5 rounded-lg transition-all animate-fadeIn">
                  <CheckCircle2 className="w-4 h-4 text-[#4C8C23]" />
                  ¡Cambios guardados con éxito!
                </span>
              ) : (
                guardando ? 'Guardando...' : 'Cambios sin guardar · visibles en esta versión de trabajo'
              )}
            </p>

            <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={() => intentarSalir(`/asignaturas/${asignaturaId || 'PRG101'}`)}
                className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold px-5 py-3 rounded-xl shadow-sm transition cursor-pointer"
              >
                Salir
              </button>

              <button
                type="submit"
                disabled={guardando}
                className="inline-flex items-center gap-2 bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-6 py-3 rounded-xl shadow-sm transition cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Guardar
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Nota Inferior Institucional */}
      <div className="text-xs text-gray-400 px-1">
        <p>Los cambios de esta asignatura se reflejarán en los programas vinculados a los planes de estudio correspondientes.</p>
      </div>

      {/* Modal de Confirmación de Salida */}
      <ModalAlertaSalida
        isOpen={modalSalidaAbierto}
        mensaje="¿Ya guardaste los cambios antes de salir?"
        onConfirmar={() => {
          setModalSalidaAbierto(false);
          if (rutaDestinoPendiente) navigate(rutaDestinoPendiente);
        }}
        onCancelar={() => {
          setModalSalidaAbierto(false);
          setRutaDestinoPendiente(null);
        }}
      />
    </div>
  );
};