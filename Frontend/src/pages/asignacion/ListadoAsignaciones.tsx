import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Edit3, Eye, Layers, Plus, Search, Users, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SinAcceso } from '../../components/asignaciones/SinAcceso';
import { BotonEstadoAsignacion } from '../../components/asignaciones/BotonEstadoAsignacion';
import { UsuarioAsignado } from '../../components/asignaciones/UsuarioAsignado';
import { ModalDesactivarAsignacion } from '../../components/modals/ModalDesactivarAsignacion';
import { asignacionesApi, type AsignacionApi, type TipoAsignacion } from '../../services/asignacionesApi';

/** Un plan o asignatura con todos los usuarios que lo tienen asignado. */
interface ElementoAsignado {
  clave: string;
  datos: AsignacionApi;
  asignaciones: AsignacionApi[];
}

export const ListadoAsignaciones: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const rolActual = (user?.rol as string) || '';
  const esSuperUsuario = rolActual === 'SUPER_USUARIO';
  const esAdministrador = rolActual === 'ADMINISTRADOR';

  const [tabActiva, setTabActiva] = useState<TipoAsignacion>('planes');
  const [asignaciones, setAsignaciones] = useState<AsignacionApi[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [recarga, setRecarga] = useState(0);

  const [busqueda, setBusqueda] = useState('');
  const [facultadFiltro, setFacultadFiltro] = useState('Todas');
  const [estadoFiltro, setEstadoFiltro] = useState('Todas');

  const [porDesactivar, setPorDesactivar] = useState<AsignacionApi | null>(null);
  const [claveDetalle, setClaveDetalle] = useState<string | null>(null);
  const [reactivando, setReactivando] = useState(false);

  const tieneAcceso = esSuperUsuario || esAdministrador;

  useEffect(() => {
    if (!tieneAcceso) return;
    let vigente = true;
    asignacionesApi.listar()
      .then((datos) => {
        if (!vigente) return;
        setAsignaciones(datos);
        setError('');
      })
      .catch((causa: unknown) => {
        if (vigente) setError(causa instanceof Error ? causa.message : 'No se pudieron cargar las asignaciones.');
      })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [tieneAcceso, recarga]);

  const reactivar = async (asignacion: AsignacionApi) => {
    setReactivando(true);
    setError('');
    try {
      await asignacionesApi.activar(asignacion.tipo, asignacion.idAsignacion);
      setRecarga((actual) => actual + 1);
    } catch (causa) {
      setClaveDetalle(null);
      setError(causa instanceof Error ? causa.message : 'No se pudo reactivar la asignación.');
    } finally {
      setReactivando(false);
    }
  };

  const limpiarFiltros = () => {
    setBusqueda('');
    setFacultadFiltro('Todas');
    setEstadoFiltro('Todas');
  };

  // Dos sedes pueden tener facultades con el mismo nombre: se distinguen por id.
  const facultadesDisponibles = useMemo(() => {
    const porId = new Map<string, string>();
    asignaciones.forEach((item) =>
      porId.set(String(item.idFacultad), `${item.nombreFacultad} (${item.nombreSede})`));
    return [...porId].sort((a, b) => a[1].localeCompare(b[1]));
  }, [asignaciones]);

  const elementos = useMemo(() => {
    const grupos = new Map<string, ElementoAsignado>();
    asignaciones.forEach((item) => {
      const clave = `${item.tipo}-${item.idElemento}`;
      const grupo = grupos.get(clave) ?? { clave, datos: item, asignaciones: [] };
      grupo.asignaciones.push(item);
      grupos.set(clave, grupo);
    });
    return [...grupos.values()];
  }, [asignaciones]);

  const elementosFiltrados = useMemo(() => {
    const texto = busqueda.toLowerCase().trim();
    const tieneActivas = (elemento: ElementoAsignado) =>
      elemento.asignaciones.some((item) => item.estado === 'activa');
    return elementos
      .filter(({ datos }) => datos.tipo === tabActiva
        && (facultadFiltro === 'Todas' || String(datos.idFacultad) === facultadFiltro))
      .map((elemento) => {
        const coincideElemento =
          `${elemento.datos.codigoElemento} ${elemento.datos.nombreElemento}`.toLowerCase().includes(texto);
        return {
          ...elemento,
          asignaciones: elemento.asignaciones.filter((item) =>
            (estadoFiltro === 'Todas' || item.estado === estadoFiltro)
            && (coincideElemento || item.nombreUsuario.toLowerCase().includes(texto))),
        };
      })
      .filter((elemento) => elemento.asignaciones.length > 0)
      .sort((a, b) => Number(tieneActivas(b)) - Number(tieneActivas(a)));
  }, [elementos, tabActiva, busqueda, facultadFiltro, estadoFiltro]);

  const totalActivas = asignaciones.filter((item) => item.estado === 'activa').length;
  const detalle = elementos.find((elemento) => elemento.clave === claveDetalle);

  if (!user || !tieneAcceso) return <SinAcceso />;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 relative">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-[#050758] tracking-tight">
            Gestión de Asignaciones
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            {esSuperUsuario
              ? 'Administra la vinculación institucional organizada por planes de estudio y asignaturas.'
              : `Administra las asignaciones para la facultad de ${user.facultadNombre ?? ''}.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/app/operations/assign/nuevo')}
          className="inline-flex items-center gap-2 bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Crear nueva asignación
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <p className="text-3xl font-extrabold text-[#050758]">{totalActivas}</p>
          <p className="text-sm font-bold text-gray-800 mt-2">Asignaciones activas</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <p className="text-3xl font-extrabold text-[#050758]">{asignaciones.length}</p>
          <p className="text-sm font-bold text-gray-800 mt-2">Total de asignaciones</p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <p className="text-3xl font-extrabold text-[#050758]">
            {esSuperUsuario ? 'Global' : 'Facultad'}
          </p>
          <p className="text-sm font-bold text-gray-800 mt-2">Alcance institucional</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
        <div className="flex border-b border-gray-200 gap-8">
          <button
            type="button"
            onClick={() => setTabActiva('planes')}
            className={`pb-3 text-sm font-bold transition cursor-pointer relative ${
              tabActiva === 'planes'
                ? 'text-[#050758] border-b-2 border-[#050758]'
                : 'text-gray-400 hover:text-gray-600 border-b-2 border-transparent'
            }`}
          >
            Asignaciones de planes de estudio
          </button>
          <button
            type="button"
            onClick={() => setTabActiva('asignaturas')}
            className={`pb-3 text-sm font-bold transition cursor-pointer relative ${
              tabActiva === 'asignaturas'
                ? 'text-[#050758] border-b-2 border-[#050758]'
                : 'text-gray-400 hover:text-gray-600 border-b-2 border-transparent'
            }`}
          >
            Asignaciones de asignaturas
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pt-2">
          <div className="md:col-span-5 border border-gray-200 rounded-xl px-3.5 py-2 flex flex-col justify-center">
            <label className="text-[10px] font-medium text-gray-400">Buscar por nombre, código o usuario</label>
            <div className="flex items-center gap-2 mt-0.5">
              <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Ej. Sistemas, PRG101, Lucía..."
                className="w-full text-xs text-gray-800 placeholder-gray-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3 border border-gray-200 rounded-xl px-3.5 py-2 flex flex-col justify-center">
            <label className="text-[10px] font-medium text-gray-400">Facultad</label>
            {esSuperUsuario ? (
                <select
                  value={facultadFiltro}
                  onChange={(e) => setFacultadFiltro(e.target.value)}
                  className="w-full text-xs font-medium text-gray-800 bg-transparent mt-0.5 focus:outline-none cursor-pointer"
                >
                  <option value="Todas">Todas las facultades</option>
                  {facultadesDisponibles.map(([id, nombre]) => (
                    <option key={id} value={id}>{nombre}</option>
                  ))}
                </select>
            ) : (
              <span className="text-xs font-medium text-gray-800 mt-0.5 truncate">
                {user.facultadNombre}
              </span>
            )}
          </div>

          <div className="md:col-span-2 border border-gray-200 rounded-xl px-3.5 py-2 flex flex-col justify-center">
            <label className="text-[10px] font-medium text-gray-400">Estado</label>
            <select
              value={estadoFiltro}
              onChange={(e) => setEstadoFiltro(e.target.value)}
              className="w-full text-xs font-medium text-gray-800 bg-transparent mt-0.5 focus:outline-none cursor-pointer"
            >
              <option value="Todas">Todos</option>
              <option value="activa">Activas</option>
              <option value="inactiva">Inactivas</option>
            </select>
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="button"
              onClick={limpiarFiltros}
              className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold py-3 px-4 rounded-xl transition cursor-pointer"
            >
              Borrar filtros
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
            <p className="text-xs font-bold">{error}</p>
          </div>
        )}

        <div className="overflow-x-auto border border-gray-200/80 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F3F4F8] text-gray-500 text-[11px] font-semibold border-b border-gray-200/80">
                <th className="py-3.5 px-5">
                  {tabActiva === 'planes' ? 'Plan de estudio' : 'Asignatura'}
                </th>
                <th className="py-3.5 px-4">Facultad</th>
                <th className="py-3.5 px-4">Usuarios asignados y estado</th>
                <th className="py-3.5 px-5 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {cargando ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-gray-400">
                    Cargando asignaciones...
                  </td>
                </tr>
              ) : elementosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-gray-400">
                    No se encontraron registros en este apartado.
                  </td>
                </tr>
              ) : (
                // Una fila por usuario, para que sus acciones queden en la columna de acciones.
                elementosFiltrados.flatMap((elemento) => elemento.asignaciones.map((item, indice) => (
                  <tr key={`${elemento.clave}-${item.idAsignacion}`}>
                    {indice === 0 && (
                      <>
                        <td rowSpan={elemento.asignaciones.length} className="align-top py-4 px-5 font-bold text-gray-900">
                          <div className="flex items-center gap-2.5">
                            {tabActiva === 'planes'
                              ? <Layers className="w-4 h-4 shrink-0 text-[#050758]" />
                              : <BookOpen className="w-4 h-4 shrink-0 text-[#050758]" />}
                            <span>{elemento.datos.codigoElemento} · {elemento.datos.nombreElemento}</span>
                          </div>
                        </td>
                        <td rowSpan={elemento.asignaciones.length} className="align-top py-4 px-4 text-gray-600">
                          <p>{elemento.datos.nombreFacultad}</p>
                          <p className="text-[11px] text-gray-400 mt-0.5">{elemento.datos.nombreSede}</p>
                        </td>
                      </>
                    )}
                    <td className="py-4 px-4">
                      <UsuarioAsignado asignacion={item} />
                    </td>
                    <td className="py-4 px-5">
                      <div className="flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => setClaveDetalle(elemento.clave)}
                          title="Ver detalle completo"
                          aria-label="Ver detalle completo"
                          className="text-[#050758] hover:text-[#090c7a] transition cursor-pointer p-1"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/app/operations/assign/editar/${elemento.clave}`)}
                          title="Editar usuarios asignados"
                          aria-label="Editar usuarios asignados"
                          className="text-amber-600 hover:text-amber-800 transition cursor-pointer p-1"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <BotonEstadoAsignacion
                          asignacion={item}
                          deshabilitado={reactivando}
                          onDesactivar={setPorDesactivar}
                          onReactivar={(asignacion) => void reactivar(asignacion)}
                        />
                      </div>
                    </td>
                  </tr>
                )))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL DETALLE (OJITO) */}
      {detalle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-gray-200 w-full max-w-lg p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Detalle de Asignación por {detalle.datos.tipo === 'planes' ? 'Plan' : 'Asignatura'}
                </h3>
                <p className="text-xs text-gray-500">Listado de usuarios vinculados a este elemento.</p>
              </div>
              <button
                type="button"
                onClick={() => setClaveDetalle(null)}
                className="text-gray-400 hover:text-gray-600 transition cursor-pointer p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-gray-50 border border-gray-200/80 rounded-xl p-4 space-y-1">
              <p className="text-xs font-bold text-gray-900">
                {detalle.datos.codigoElemento} · {detalle.datos.nombreElemento}
              </p>
              <p className="text-[11px] text-gray-500">Facultad: {detalle.datos.nombreFacultad} · Sede {detalle.datos.nombreSede}</p>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[#050758] uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4" /> Usuarios asignados ({detalle.asignaciones.length})
              </h4>
              <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {detalle.asignaciones.map((item) => (
                  <li
                    key={item.idAsignacion}
                    className="text-xs p-2.5 rounded-lg border bg-white border-gray-200 text-gray-800 font-medium flex items-center justify-between"
                  >
                    <span>
                      {item.nombreUsuario}
                      <span className="block text-[11px] text-gray-500 font-normal">{item.correo}</span>
                    </span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${
                      item.estado === 'activa' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'
                    }`}>
                      {item.estado === 'activa' ? 'Activa' : 'Inactiva'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setClaveDetalle(null)}
                className="bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-6 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
              >
                Cerrar detalle
              </button>
            </div>
          </div>
        </div>
      )}

      {porDesactivar && (
        <ModalDesactivarAsignacion
          asignacion={porDesactivar}
          onCerrar={() => setPorDesactivar(null)}
          onDesactivada={() => {
            setPorDesactivar(null);
            setRecarga((actual) => actual + 1);
          }}
        />
      )}
    </div>
  );
};
