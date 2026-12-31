import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Info, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SelectorAsignacion, type OpcionAsignacion } from '../../components/asignaciones/SelectorAsignacion';
import { SinAcceso } from '../../components/asignaciones/SinAcceso';
import {
  asignacionesApi,
  type AsignacionesOpcionesApi,
  type ElementoOpcionApi,
  type UsuarioOpcionApi,
} from '../../services/asignacionesApi';

const opcionUsuario = (usuario: UsuarioOpcionApi): OpcionAsignacion => ({
  id: usuario.idUsuario,
  texto: `${usuario.nombreCompleto}${usuario.rol === 'ADMINISTRADOR' ? ' (Administrador)' : ''}`,
  busqueda: `${usuario.nombreCompleto} ${usuario.correo}`,
});

const opcionElemento = (elemento: ElementoOpcionApi): OpcionAsignacion => ({
  id: elemento.idElemento,
  texto: `${elemento.codigo} · ${elemento.nombre}`,
  busqueda: `${elemento.codigo} ${elemento.nombre}`,
});

const Resumen: React.FC<{ titulo: string; vacio: string; opciones: OpcionAsignacion[]; ids: number[] }> = ({
  titulo, vacio, opciones, ids,
}) => (
  <div className="space-y-2">
    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#050758] bg-[#050758]/10 px-3 py-1 rounded-full">
      {ids.length} {titulo}
    </span>
    <ul className="text-xs text-gray-600 space-y-1 pl-1">
      {opciones.filter((opcion) => ids.includes(opcion.id)).map((opcion) => (
        <li key={opcion.id}>• {opcion.texto}</li>
      ))}
      {ids.length === 0 && <li className="text-gray-400 italic">{vacio}</li>}
    </ul>
  </div>
);

export const CrearAsignacion: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const esSuperUsuario = user?.rol === 'SUPER_USUARIO';
  const tieneAcceso = esSuperUsuario || user?.rol === 'ADMINISTRADOR';

  const [opciones, setOpciones] = useState<AsignacionesOpcionesApi | null>(null);
  const [errorCarga, setErrorCarga] = useState('');
  const [facultadElegida, setFacultadElegida] = useState('');
  const [idsUsuarios, setIdsUsuarios] = useState<number[]>([]);
  const [idsPlanes, setIdsPlanes] = useState<number[]>([]);
  const [idsAsignaturas, setIdsAsignaturas] = useState<number[]>([]);
  const [mensajeExito, setMensajeExito] = useState('');
  const [errorGuardado, setErrorGuardado] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!tieneAcceso) return;
    let vigente = true;
    asignacionesApi.obtenerOpciones()
      .then((datos) => { if (vigente) setOpciones(datos); })
      .catch((error: unknown) => {
        if (vigente) setErrorCarga(error instanceof Error ? error.message : 'No se pudieron cargar las opciones.');
      });
    return () => { vigente = false; };
  }, [tieneAcceso]);

  if (!user || !tieneAcceso) return <SinAcceso />;

  // Usuarios, planes y asignaturas se ofrecen siempre de una sola facultad.
  const idFacultad = esSuperUsuario
    ? (facultadElegida ? Number(facultadElegida) : null)
    : opciones?.facultades[0]?.idFacultad ?? null;
  const usuarios = (opciones?.usuarios ?? []).filter((item) => item.idFacultad === idFacultad).map(opcionUsuario);
  const planes = (opciones?.planes ?? []).filter((item) => item.idFacultad === idFacultad).map(opcionElemento);
  const asignaturas = (opciones?.asignaturas ?? []).filter((item) => item.idFacultad === idFacultad).map(opcionElemento);
  const sinFacultad = idFacultad === null;

  const limpiarSeleccion = () => {
    setIdsUsuarios([]);
    setIdsPlanes([]);
    setIdsAsignaturas([]);
  };

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorGuardado('');
    setMensajeExito('');
    if (idsUsuarios.length === 0 || (idsPlanes.length === 0 && idsAsignaturas.length === 0)) {
      setErrorGuardado('Selecciona al menos un usuario y un plan o una asignatura.');
      return;
    }

    setGuardando(true);
    try {
      const { creadas, reactivadas, existentes } = await asignacionesApi.crear({
        idsUsuarios, idsPlanes, idsAsignaturas,
      });
      setMensajeExito([
        `Asignaciones creadas: ${creadas}.`,
        reactivadas > 0 ? `Reactivadas: ${reactivadas}.` : '',
        existentes > 0 ? `Ya existían: ${existentes}.` : '',
      ].filter(Boolean).join(' '));
      limpiarSeleccion();
    } catch (error) {
      setErrorGuardado(error instanceof Error ? error.message : 'No se pudieron guardar las asignaciones.');
    } finally {
      setGuardando(false);
    }
  };

  const tarjeta = 'bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]';

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-[#050758] tracking-tight">
            Crear asignaciones de planes y asignaturas
          </h2>
          <p className="text-xs text-gray-500 mt-1 font-medium">
            {esSuperUsuario
              ? 'Superusuario · Asigna a administradores y usuarios estándar de cualquier facultad.'
              : `${user.facultadNombre ?? ''} · Asigna planes y asignaturas a usuarios estándar de tu facultad.`}
          </p>
        </div>

        {esSuperUsuario && (
          <label className="bg-white border border-gray-200 rounded-xl px-4 py-2 flex flex-col justify-center shadow-xs">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Facultad</span>
            <select
              value={facultadElegida}
              onChange={(e) => {
                setFacultadElegida(e.target.value);
                limpiarSeleccion();
              }}
              className="text-xs font-bold text-[#050758] bg-transparent mt-0.5 focus:outline-none cursor-pointer"
            >
              <option value="">Selecciona una facultad</option>
              {opciones?.facultades.map((facultad) => (
                <option key={facultad.idFacultad} value={facultad.idFacultad}>
                  {facultad.nombreFacultad} ({facultad.nombreSede})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {errorCarga && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
          <p className="text-xs font-bold">{errorCarga}</p>
        </div>
      )}
      {esSuperUsuario && sinFacultad && (
        <div className="bg-[#050758]/5 border border-[#050758]/15 rounded-xl p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#050758] shrink-0 mt-0.5" />
          <p className="text-xs text-[#050758] font-medium leading-relaxed">
            Elige primero una facultad: un plan o una asignatura solo puede asignarse a usuarios de su misma facultad.
          </p>
        </div>
      )}

      <form onSubmit={handleGuardar} className="space-y-6">
        <div className={`${tarjeta} space-y-5`}>
          <div>
            <h3 className="text-sm font-bold text-gray-900">Usuarios destinatarios</h3>
            <p className="text-xs text-gray-500 mt-0.5">Busca por nombre o correo y agrega uno o varios usuarios.</p>
          </div>
          <SelectorAsignacion
            enFila
            etiquetaBusqueda="1. Buscar usuario por nombre o correo"
            placeholder="Ej. Lucía, Méndez..."
            etiquetaSeleccion="2. Seleccionar de la lista"
            etiquetaSeleccionados="Usuarios seleccionados"
            mensajeVacio="Ningún usuario seleccionado todavía."
            opciones={usuarios}
            seleccionados={idsUsuarios}
            onCambiar={setIdsUsuarios}
            deshabilitado={sinFacultad}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className={`${tarjeta} space-y-4`}>
            <h3 className="text-sm font-bold text-gray-900">Planes de estudio</h3>
            <SelectorAsignacion
              etiquetaBusqueda="Buscar por nombre o código"
              placeholder="Ej. Sistemas..."
              etiquetaSeleccion="Seleccionar plan"
              etiquetaSeleccionados="Planes seleccionados"
              mensajeVacio="Ningún plan seleccionado."
              opciones={planes}
              seleccionados={idsPlanes}
              onCambiar={setIdsPlanes}
              deshabilitado={sinFacultad}
            />
          </div>
          <div className={`${tarjeta} space-y-4`}>
            <h3 className="text-sm font-bold text-gray-900">Asignaturas</h3>
            <SelectorAsignacion
              etiquetaBusqueda="Buscar por nombre o código"
              placeholder="Ej. PRG101, Programación..."
              etiquetaSeleccion="Seleccionar asignatura"
              etiquetaSeleccionados="Asignaturas seleccionadas"
              mensajeVacio="Ninguna asignatura seleccionada."
              opciones={asignaturas}
              seleccionados={idsAsignaturas}
              onCambiar={setIdsAsignaturas}
              deshabilitado={sinFacultad}
            />
          </div>
        </div>

        <div className={`${tarjeta} space-y-6`}>
          <h3 className="text-sm font-bold text-gray-900">Resumen de asignación</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Resumen titulo="usuarios" vacio="Ningún usuario" opciones={usuarios} ids={idsUsuarios} />
            <Resumen titulo="planes" vacio="Ningún plan" opciones={planes} ids={idsPlanes} />
            <Resumen titulo="asignaturas" vacio="Ninguna asignatura" opciones={asignaturas} ids={idsAsignaturas} />
          </div>

          <div className="bg-[#050758]/5 border border-[#050758]/15 rounded-xl p-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-[#050758] shrink-0 mt-0.5" />
            <p className="text-xs text-[#050758] font-medium leading-relaxed">
              Los usuarios seleccionados podrán editar los planes y asignaturas indicados desde su panel, pero no crearlos ni eliminarlos. Asignar un plan no incluye sus asignaturas: agrégalas también si deben editarlas.
            </p>
          </div>

          {mensajeExito && (
            <div role="status" className="bg-[#8CB83C]/20 border border-[#8CB83C]/60 text-[#2D5A1E] rounded-xl px-4 py-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#4C8C23]" />
              <p className="text-xs font-bold">{mensajeExito}</p>
            </div>
          )}
          {errorGuardado && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
              <p className="text-xs font-bold">{errorGuardado}</p>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={() => navigate('/app/operations/assign')}
              className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold px-5 py-3 rounded-xl shadow-sm transition cursor-pointer"
            >
              Salir
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex items-center gap-2 bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-6 py-3 rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {guardando ? 'Guardando...' : 'Guardar asignaciones'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
