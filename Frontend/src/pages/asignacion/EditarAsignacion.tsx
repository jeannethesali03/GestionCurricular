import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Info, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SelectorAsignacion } from '../../components/asignaciones/SelectorAsignacion';
import { SinAcceso } from '../../components/asignaciones/SinAcceso';
import { BotonEstadoAsignacion } from '../../components/asignaciones/BotonEstadoAsignacion';
import { UsuarioAsignado } from '../../components/asignaciones/UsuarioAsignado';
import { ModalDesactivarAsignacion } from '../../components/modals/ModalDesactivarAsignacion';
import { asignacionesApi, type AsignacionApi, type UsuarioOpcionApi } from '../../services/asignacionesApi';

export const EditarAsignacion: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { clave } = useParams<{ clave: string }>(); // "planes-1" o "asignaturas-1"

  const tieneAcceso = user?.rol === 'SUPER_USUARIO' || user?.rol === 'ADMINISTRADOR';

  const [asignaciones, setAsignaciones] = useState<AsignacionApi[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioOpcionApi[]>([]);
  const [cargando, setCargando] = useState(true);
  const [recarga, setRecarga] = useState(0);
  const [idsNuevos, setIdsNuevos] = useState<number[]>([]);
  const [porDesactivar, setPorDesactivar] = useState<AsignacionApi | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [mensajeExito, setMensajeExito] = useState('');

  useEffect(() => {
    if (!tieneAcceso) return;
    let vigente = true;
    Promise.all([asignacionesApi.listar(), asignacionesApi.obtenerOpciones()])
      .then(([lista, opciones]) => {
        if (!vigente) return;
        setAsignaciones(lista.filter((item) => `${item.tipo}-${item.idElemento}` === clave));
        setUsuarios(opciones.usuarios);
      })
      .catch((causa: unknown) => {
        if (vigente) setError(causa instanceof Error ? causa.message : 'No se pudo cargar la asignación.');
      })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [tieneAcceso, clave, recarga]);

  if (!user || !tieneAcceso) return <SinAcceso />;
  if (cargando) return <p className="py-12 text-center text-xs text-gray-400">Cargando asignación...</p>;

  const elemento = asignaciones[0];
  if (!elemento) {
    return error ? (
      <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
        <p className="text-xs font-bold">{error}</p>
      </div>
    ) : <SinAcceso />;
  }

  const disponibles = usuarios
    .filter((usuario) => usuario.idFacultad === elemento.idFacultad
      && !asignaciones.some((item) => item.idUsuario === usuario.idUsuario))
    .map((usuario) => ({
      id: usuario.idUsuario,
      texto: `${usuario.nombreCompleto}${usuario.rol === 'ADMINISTRADOR' ? ' (Administrador)' : ''}`,
      busqueda: `${usuario.nombreCompleto} ${usuario.correo}`,
    }));

  const ejecutar = async (accion: () => Promise<unknown>, exito: string) => {
    setProcesando(true);
    setError('');
    setMensajeExito('');
    try {
      await accion();
      setMensajeExito(exito);
      setRecarga((actual) => actual + 1);
      return true;
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No se pudo actualizar la asignación.');
      return false;
    } finally {
      setProcesando(false);
    }
  };

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const guardado = await ejecutar(() => asignacionesApi.crear({
      idsUsuarios: idsNuevos,
      idsPlanes: elemento.tipo === 'planes' ? [elemento.idElemento] : [],
      idsAsignaturas: elemento.tipo === 'asignaturas' ? [elemento.idElemento] : [],
    }), 'Usuarios agregados correctamente.');
    if (guardado) setIdsNuevos([]);
  };

  const tarjeta = 'bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]';

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div>
        <h2 className="text-3xl font-bold text-[#050758] tracking-tight">Editar asignación de usuarios</h2>
        <p className="text-xs text-gray-500 mt-1 font-medium">
          Agrega usuarios o cambia el estado de los ya asignados. El plan o asignatura no puede modificarse aquí.
        </p>
      </div>

      <div className={`${tarjeta} space-y-4`}>
        <h3 className="text-sm font-bold text-gray-900">Elemento académico (fijo)</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-gray-50 border border-gray-200/80 rounded-xl p-4">
          <div>
            <span className="block text-[10px] font-bold text-gray-400 uppercase">Tipo de elemento</span>
            <span className="text-xs font-bold text-[#050758]">
              {elemento.tipo === 'planes' ? 'Plan de estudio' : 'Asignatura'}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-gray-400 uppercase">Código y nombre</span>
            <span className="text-xs font-bold text-gray-800">
              {elemento.codigoElemento} · {elemento.nombreElemento}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold text-gray-400 uppercase">Facultad</span>
            <span className="text-xs font-medium text-gray-600">
              {elemento.nombreFacultad} · Sede {elemento.nombreSede}
            </span>
          </div>
        </div>
      </div>

      <div className={`${tarjeta} space-y-4`}>
        <h3 className="text-sm font-bold text-gray-900">Usuarios asignados ({asignaciones.length})</h3>
        <ul className="space-y-2 text-xs">
          {asignaciones.map((item) => (
            <li key={item.idAsignacion} className="border border-gray-200 rounded-xl px-4 py-2.5">
              <UsuarioAsignado asignacion={item}>
                <BotonEstadoAsignacion
                  asignacion={item}
                  deshabilitado={procesando}
                  onDesactivar={setPorDesactivar}
                  onReactivar={(asignacion) => void ejecutar(
                    () => asignacionesApi.activar(asignacion.tipo, asignacion.idAsignacion),
                    'Asignación reactivada.')}
                />
              </UsuarioAsignado>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={handleGuardar} className={`${tarjeta} space-y-5`}>
        <div>
          <h3 className="text-sm font-bold text-gray-900">Agregar usuarios</h3>
          <p className="text-xs text-gray-500 mt-0.5">Solo aparecen usuarios de la misma facultad que aún no están asignados.</p>
        </div>
        <SelectorAsignacion
          enFila
          etiquetaBusqueda="1. Buscar usuario por nombre o correo"
          placeholder="Ej. Lucía, Méndez..."
          etiquetaSeleccion="2. Seleccionar de la lista"
          etiquetaSeleccionados="Usuarios por agregar"
          mensajeVacio="Ningún usuario por agregar."
          opciones={disponibles}
          seleccionados={idsNuevos}
          onCambiar={setIdsNuevos}
        />

        <div className="bg-[#050758]/5 border border-[#050758]/15 rounded-xl p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#050758] shrink-0 mt-0.5" />
          <p className="text-xs text-[#050758] font-medium leading-relaxed">
            Desactivar una asignación requiere el código que enviaremos a tu correo.
          </p>
        </div>

        {mensajeExito && (
          <div role="status" className="bg-[#8CB83C]/20 border border-[#8CB83C]/60 text-[#2D5A1E] rounded-xl px-4 py-3 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#4C8C23]" />
            <p className="text-xs font-bold">{mensajeExito}</p>
          </div>
        )}
        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
            <p className="text-xs font-bold">{error}</p>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
          <button
            type="button"
            onClick={() => navigate('/app/operations/assign')}
            className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold px-5 py-3 rounded-xl shadow-sm transition cursor-pointer"
          >
            Volver al listado
          </button>
          <button
            type="submit"
            disabled={procesando || idsNuevos.length === 0}
            className="inline-flex items-center gap-2 bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-6 py-3 rounded-xl shadow-sm transition cursor-pointer disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed"
          >
            <Save className="w-4 h-4" />
            Guardar cambios
          </button>
        </div>
      </form>

      {porDesactivar && (
        <ModalDesactivarAsignacion
          asignacion={porDesactivar}
          onCerrar={() => setPorDesactivar(null)}
          onDesactivada={() => {
            setPorDesactivar(null);
            setError('');
            setMensajeExito('Asignación desactivada.');
            setRecarga((actual) => actual + 1);
          }}
        />
      )}
    </div>
  );
};
