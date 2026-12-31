import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Info, Plus, ShieldCheck, Eye, Edit3, Trash2, RotateCcw, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { universidadApi, type FacultadApi } from '../../services/universidadApi';
import { asignaturasApi, ErrorAsignaturas, type AsignaturaApi } from '../../services/asignaturasApi';
import { normalizar } from '../../utils/texto';

export interface AsignaturaPrograma {
  id: string;
  nombre: string;
  codigo: string;
  unidadesValorativas: number;
  responsable: string;
  idFacultad: number | null;
  facultad: string;
  idSede: number | null;
  estado: 'activo' | 'inactivo';
}

export const AsignaturasUsuario: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [asignaturas, setAsignaturas] = useState<AsignaturaPrograma[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [sedesActivas, setSedesActivas] = useState<{ id: number; nombre: string }[]>([]);
  const [facultadesDisponibles, setFacultadesDisponibles] = useState<FacultadApi[]>([]);
  const [errorFacultades, setErrorFacultades] = useState('');
  const [errorAsignaturas, setErrorAsignaturas] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [facultadFiltro, setFacultadFiltro] = useState('Todas');
  const [sedeFiltro, setSedeFiltro] = useState('Todas');
  const [estadoFiltro, setEstadoFiltro] = useState<'Todas' | 'activo' | 'inactivo'>('Todas');
  const [recarga, setRecarga] = useState(0);
  const [asignaturaPendiente, setAsignaturaPendiente] = useState<AsignaturaPrograma | null>(null);
  const [codigoConfirmacion, setCodigoConfirmacion] = useState('');
  const [mensajeCodigo, setMensajeCodigo] = useState('');
  const [errorOperacion, setErrorOperacion] = useState('');
  const [procesandoOperacion, setProcesandoOperacion] = useState(false);

  const rolActual = (user?.rol as string) || '';
  const esAdministrador = rolActual === 'ADMINISTRADOR';
  const esSuperUsuario = rolActual === 'SUPER_USUARIO';
  const esEstandar = rolActual === 'USUARIO_ESTANDAR' || rolActual === 'USUARIO';

  useEffect(() => {
    if (!user) return;
    let vigente = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Mark the list pending before loading the current user scope.
    setCargando(true);
    setErrorAsignaturas('');
    asignaturasApi.listar(rolActual === 'SUPER_USUARIO' || rolActual === 'ADMINISTRADOR')
      .then((datos) => {
        if (vigente) setAsignaturas(datos.map(convertirAsignatura));
      })
      .catch((error: unknown) => {
        if (vigente) {
          setAsignaturas([]);
          setErrorAsignaturas(error instanceof Error ? error.message : 'No se pudieron cargar las asignaturas.');
        }
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => { vigente = false; };
  }, [user, rolActual, recarga]);

  // Sede y facultad solo se filtran con alcance global; los demás ven una única facultad.
  useEffect(() => {
    if (!esSuperUsuario) return;
    let vigente = true;
    Promise.all([universidadApi.listarFacultades(), universidadApi.listarSedes()])
      .then(([facultades, sedes]) => {
        if (vigente) {
          setFacultadesDisponibles(facultades);
          setSedesActivas(sedes.map((sede) => ({ id: sede.idSede, nombre: sede.nombreSede })));
        }
      })
      .catch((error: unknown) => {
        if (vigente) {
          setErrorFacultades(
            error instanceof Error ? error.message : 'No se pudieron cargar sedes y facultades.',
          );
        }
      });
    return () => { vigente = false; };
  }, [esSuperUsuario]);

  // Al elegir una sede solo se ofrecen sus facultades; el nombre puede repetirse entre sedes.
  const facultadesDeSede = facultadesDisponibles.filter((facultad) =>
    sedeFiltro === 'Todas' || String(facultad.idSede) === sedeFiltro);

  const coincidencias = useMemo(() => {
    const texto = normalizar(busqueda.trim());
    return asignaturas.filter((item) =>
      normalizar(`${item.codigo} ${item.nombre}`).includes(texto)
      && (sedeFiltro === 'Todas' || String(item.idSede) === sedeFiltro)
      && (facultadFiltro === 'Todas' || String(item.idFacultad) === facultadFiltro));
  }, [asignaturas, busqueda, facultadFiltro, sedeFiltro]);

  const hayFiltros = busqueda !== '' || sedeFiltro !== 'Todas'
    || facultadFiltro !== 'Todas' || estadoFiltro !== 'Todas';
  const limpiarFiltros = () => {
    setBusqueda('');
    setSedeFiltro('Todas');
    setFacultadFiltro('Todas');
    setEstadoFiltro('Todas');
  };

  // Las inactivas siempre quedan al final del catálogo.
  const asignaturasFiltradas = useMemo(() => coincidencias
    .filter((item) => estadoFiltro === 'Todas' || item.estado === estadoFiltro)
    .sort((a, b) => Number(a.estado === 'inactivo') - Number(b.estado === 'inactivo')),
  [coincidencias, estadoFiltro]);

  const totalActivas = coincidencias.filter((item) => item.estado === 'activo').length;
  const totalInactivas = coincidencias.length - totalActivas;
  const totalUnidadesValorativas = coincidencias.reduce(
    (total, item) => total + item.unidadesValorativas, 0);

  if (!user) return null;

  const obtenerEncabezado = () => {
    if (rolActual === 'USUARIO_ESTANDAR' || rolActual === 'USUARIO') {
      return {
        titulo: 'Mis Asignaturas Asignadas',
        subtitulo: `${user.facultadNombre ?? ''} · Listado exclusivo de programas bajo tu responsabilidad con permisos de edición.`,
      };
    }
    if (rolActual === 'ADMINISTRADOR') {
      return {
        titulo: 'Asignaturas de Facultad',
        subtitulo: `${user.facultadNombre ?? ''} · Administración integral, consulta y edición de todos los programas de la facultad.`,
      };
    }
    return {
      titulo: 'Todas las Asignaturas del Sistema',
      subtitulo: 'Acceso global a catálogos, programas y edición de asignaturas de todas las facultades.',
    };
  };

  const encabezado = obtenerEncabezado();

  const abrirDesactivacion = (asignatura: AsignaturaPrograma) => {
    setAsignaturaPendiente(asignatura);
    setCodigoConfirmacion('');
    setErrorOperacion('');
    setMensajeCodigo('');
  };

  const cerrarDesactivacion = () => {
    setAsignaturaPendiente(null);
    setErrorOperacion('');
  };

  const solicitarCodigo = async () => {
    if (!asignaturaPendiente) return;
    setErrorOperacion('');
    setProcesandoOperacion(true);
    try {
      await asignaturasApi.solicitarCodigoDesactivacion(Number(asignaturaPendiente.id));
      setMensajeCodigo('Se envió un código de 6 dígitos a tu correo. Vence en 10 minutos.');
    } catch (error) {
      if (error instanceof ErrorAsignaturas && error.status === 429) {
        // El código anterior sigue vigente: se puede usar aunque se haya cerrado esta ventana.
        setMensajeCodigo('Ya tienes un código vigente en tu correo. Ingrésalo para continuar.');
      } else {
        setErrorOperacion(error instanceof Error ? error.message : 'No se pudo enviar el código.');
      }
    } finally {
      setProcesandoOperacion(false);
    }
  };

  const confirmarDesactivacion = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!asignaturaPendiente || codigoConfirmacion.length !== 6) return;
    setProcesandoOperacion(true);
    setErrorOperacion('');
    try {
      await asignaturasApi.desactivar(
        Number(asignaturaPendiente.id),
        codigoConfirmacion,
      );
      setAsignaturaPendiente(null);
      setRecarga((actual) => actual + 1);
    } catch (error) {
      setErrorOperacion(error instanceof Error ? error.message : 'No se pudo desactivar la asignatura.');
    } finally {
      setProcesandoOperacion(false);
    }
  };

  const reactivarAsignatura = async (asignatura: AsignaturaPrograma) => {
    setProcesandoOperacion(true);
    setErrorOperacion('');
    try {
      await asignaturasApi.activar(Number(asignatura.id));
      setRecarga((actual) => actual + 1);
    } catch (error) {
      setErrorOperacion(error instanceof Error ? error.message : 'No se pudo reactivar la asignatura.');
    } finally {
      setProcesandoOperacion(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado de Página */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-[#050758] tracking-tight">
            {encabezado.titulo}
          </h2>
          <p className="text-sm text-gray-500 mt-1">{encabezado.subtitulo}</p>
        </div>

        {rolActual !== 'USUARIO_ESTANDAR' && rolActual !== 'USUARIO' && (
          <button
            type="button"
            onClick={() => navigate('/asignaturas/nuevo')}
            className="inline-flex items-center gap-2 bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Crear nueva asignatura
          </button>
        )}
      </div>

      {/* Banner Informativo Superior */}
      <div className="bg-[#F2F4FB] border border-[#050758]/10 rounded-xl px-4 py-3.5 flex items-center gap-3">
        <Info className="w-4 h-4 text-[#050758] shrink-0" />
        <p className="text-xs font-semibold text-[#050758]">
          {rolActual === 'USUARIO_ESTANDAR' || rolActual === 'USUARIO'
            ? 'Solo ves las asignaturas que te han sido asignadas, con permiso de edición.'
            : `Visualizando catálogo completo con permisos de edición habilitados.`}
        </p>
      </div>

      {/* 3 Tarjetas Indicadoras */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <p className="text-3xl font-extrabold text-[#050758]">
            {asignaturasFiltradas.length}
          </p>
          <p className="text-xs font-bold text-gray-800 mt-3">
            {rolActual === 'USUARIO_ESTANDAR' || rolActual === 'USUARIO' ? 'Asignaturas a tu cargo' : esAdministrador ? 'Asignaturas registradas en tu facultad' : 'Asignaturas registradas'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <p className="text-3xl font-extrabold text-[#050758]">
            {!esSuperUsuario || facultadFiltro !== 'Todas' ? 1 : facultadesDeSede.length}
          </p>
          <p className="text-xs font-bold text-gray-800 mt-3">
            {!esSuperUsuario
              ? user.facultadNombre || 'Tu facultad'
              : facultadFiltro !== 'Todas'
                ? `Facultad de ${facultadesDeSede.find((facultad) => String(facultad.idFacultad) === facultadFiltro)?.nombreFacultad ?? ''}`
                : sedeFiltro === 'Todas' ? 'Facultades en sistema' : 'Facultades en la sede'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <p className="text-3xl font-extrabold text-[#050758]">
            {esEstandar ? totalUnidadesValorativas : totalActivas}
          </p>
          <p className="text-xs font-bold text-gray-800 mt-3">
            {esEstandar
              ? 'Unidades valorativas a tu cargo'
              : `Asignaturas activas · ${totalInactivas} ${totalInactivas === 1 ? 'inactiva' : 'inactivas'}`}
          </p>
        </div>
      </div>

      {/* Tarjeta Principal de Tabla y Filtros */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-gray-900">
                {rolActual === 'USUARIO_ESTANDAR' || rolActual === 'USUARIO' ? 'Mis programas asignados' : 'Catálogo de asignaturas'}
              </h3>
            </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Datos académicos, responsables y acceso directo a la edición de programas.
          </p>
          </div>
        </div>

        {/* Barra de Filtros con selector de facultad para Superusuario */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className={`border border-gray-200 rounded-xl px-3.5 py-2 flex flex-col justify-center ${
            esSuperUsuario ? 'md:col-span-3' : esEstandar ? 'md:col-span-10' : 'md:col-span-7'
          }`}>
            <label className="text-[10px] font-medium text-gray-400">
              Buscar asignatura
            </label>
            <div className="flex items-center gap-2 mt-0.5">
              <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Nombre o código de la asignatura"
                className="w-full text-xs text-gray-800 placeholder-gray-400 focus:outline-none"
              />
            </div>
          </div>

          {rolActual === 'SUPER_USUARIO' && (
            <>
              <div className="md:col-span-2 border border-gray-200 rounded-xl px-3.5 py-2 flex flex-col justify-center">
                <label className="text-[10px] font-medium text-gray-400">Sede</label>
                <select
                  value={sedeFiltro}
                  onChange={(e) => {
                    setSedeFiltro(e.target.value);
                    setFacultadFiltro('Todas');
                  }}
                  className="w-full text-xs font-medium text-gray-800 bg-transparent mt-0.5 focus:outline-none cursor-pointer"
                >
                  <option value="Todas">Todas las sedes</option>
                  {sedesActivas.map((sede) => (
                    <option key={sede.id} value={sede.id}>{sede.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3 border border-gray-200 rounded-xl px-3.5 py-2 flex flex-col justify-center">
                <label className="text-[10px] font-medium text-gray-400">Facultad</label>
                <select
                  value={facultadFiltro}
                  onChange={(e) => setFacultadFiltro(e.target.value)}
                  className="w-full text-xs font-medium text-gray-800 bg-transparent mt-0.5 focus:outline-none cursor-pointer"
                >
                  <option value="Todas">Todas las facultades</option>
                  {facultadesDeSede.map((fac) => (
                    <option key={fac.idFacultad} value={fac.idFacultad}>
                      {fac.nombreFacultad}{sedeFiltro === 'Todas' && fac.nombreSede ? ` (${fac.nombreSede})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {!esEstandar && (
            <div className={`${esSuperUsuario ? 'md:col-span-2' : 'md:col-span-3'} border border-gray-200 rounded-xl px-3.5 py-2 flex flex-col justify-center`}>
              <label className="text-[10px] font-medium text-gray-400">Estado</label>
              <select
                value={estadoFiltro}
                onChange={(e) => setEstadoFiltro(e.target.value as typeof estadoFiltro)}
                className="w-full text-xs font-medium text-gray-800 bg-transparent mt-0.5 focus:outline-none cursor-pointer"
              >
                <option value="Todas">Todas</option>
                <option value="activo">Activas</option>
                <option value="inactivo">Inactivas</option>
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={limpiarFiltros}
            disabled={!hayFiltros}
            className="md:col-span-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold py-3 px-4 rounded-xl transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Borrar filtros
          </button>
        </div>
        {errorFacultades && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
            <p className="text-xs font-bold">{errorFacultades}</p>
          </div>
        )}

        {/* Tabla de Asignaturas */}
        <div className="overflow-x-auto border border-gray-200/80 rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F3F4F8] text-gray-500 text-[11px] font-semibold border-b border-gray-200/80">
                <th className="py-3.5 px-5">Asignatura</th>
                <th className="py-3.5 px-4">Unidades</th>
                <th className="py-3.5 px-4">Responsable</th>
                <th className="py-3.5 px-4">Facultad</th>
                <th className="py-3.5 px-4">Estado</th>
                <th className="py-3.5 px-5 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {cargando ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-400">
                    Cargando asignaturas...
                  </td>
                </tr>
              ) : errorAsignaturas && asignaturas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center">
                    <div role="alert" className="inline-block bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
                      <p className="text-xs font-bold">{errorAsignaturas}</p>
                    </div>
                  </td>
                </tr>
              ) : asignaturasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-400">
                    {hayFiltros
                      ? 'Ninguna asignatura coincide con los filtros.'
                      : esEstandar
                        ? 'Aún no tienes asignaturas asignadas.'
                        : 'No hay asignaturas disponibles para mostrar.'}
                  </td>
                </tr>
              ) : (
                asignaturasFiltradas.map((asig) => (
                  <tr key={asig.id} className="hover:bg-gray-50/70 transition">
                    <td className="py-4 px-5">
                      <p className="font-bold text-gray-900">{asig.nombre}</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">{asig.codigo}</p>
                    </td>
                    <td className="py-4 px-4 text-gray-600">
                      {asig.unidadesValorativas} UV
                    </td>
                    <td className="py-4 px-4 text-gray-600">{asig.responsable}</td>
                    <td className="py-4 px-4 text-gray-600">{asig.facultad}</td>
                    <td className="py-4 px-4">
                      {asig.estado === 'activo' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <span className="w-2 h-2 rounded-full bg-emerald-600" />
                          Activo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400">
                          <span className="w-2 h-2 rounded-full bg-gray-300" />
                          Inactivo
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-5">
                      <div className="flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => navigate(`/asignaturas/${asig.id}/ver`)}
                          title="Ver detalles"
                          aria-label="Ver detalles"
                          className="text-[#050758] hover:text-[#090c7a] transition cursor-pointer p-1"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {asig.estado === 'activo' && (
                          <button
                            type="button"
                            onClick={() => navigate(`/asignaturas/${asig.id}`)}
                            title="Editar asignatura"
                            aria-label="Editar asignatura"
                            className="text-amber-600 hover:text-amber-800 transition cursor-pointer p-1"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {rolActual === 'SUPER_USUARIO' && (
                          <button
                            type="button"
                            disabled={procesandoOperacion}
                            onClick={() => asig.estado === 'activo'
                              ? abrirDesactivacion(asig)
                              : void reactivarAsignatura(asig)}
                            title={asig.estado === 'activo' ? 'Desactivar asignatura' : 'Reactivar asignatura'}
                            aria-label={asig.estado === 'activo' ? 'Desactivar asignatura' : 'Reactivar asignatura'}
                            className={`${asig.estado === 'activo' ? 'text-red-500 hover:text-red-700' : 'text-emerald-600 hover:text-emerald-800'} transition cursor-pointer p-1`}
                          >
                            {asig.estado === 'activo'
                              ? <Trash2 className="w-4 h-4" />
                              : <RotateCcw className="w-4 h-4" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pie de Tabla / Paginación */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <p className="text-xs text-gray-400">
            Mostrando {asignaturasFiltradas.length} de {asignaturas.length} registros
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled
              className="px-3.5 py-2 rounded-lg bg-gray-200/80 text-gray-400 text-xs font-medium cursor-not-allowed"
            >
              Anterior
            </button>
            <button
              type="button"
              className="w-8 h-8 rounded-lg bg-[#050758] text-white text-xs font-bold flex items-center justify-center"
            >
              1
            </button>
            <button
              type="button"
              disabled
              className="px-3.5 py-2 rounded-lg bg-gray-200/80 text-gray-400 text-xs font-medium cursor-not-allowed"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>

      {/* Nota Informativa Inferior */}
      {(rolActual === 'USUARIO_ESTANDAR' || rolActual === 'USUARIO') && (
        <div className="flex items-center gap-2 text-xs text-gray-500 pt-1">
          <ShieldCheck className="w-4 h-4 text-gray-400 shrink-0" />
          <p>
            Tu espacio muestra únicamente las asignaturas que te han sido asignadas. La creación de nuevas asignaturas está reservada a Administración.
          </p>
        </div>
      )}

      {errorOperacion && !asignaturaPendiente && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
          <p className="text-xs font-bold">{errorOperacion}</p>
        </div>
      )}

      {asignaturaPendiente && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={confirmarDesactivacion}
            className="w-full max-w-md bg-white rounded-2xl border border-gray-200 p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#050758]">Confirmar desactivación</h3>
                <p className="text-xs text-gray-500 mt-1">
                  {asignaturaPendiente.nombre} ({asignaturaPendiente.codigo}) no se eliminará; sus datos se conservarán.
                </p>
              </div>
              <button
                type="button"
                onClick={cerrarDesactivacion}
                disabled={procesandoOperacion}
                aria-label="Cerrar"
                className="text-gray-400 hover:text-gray-700 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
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
                    value={codigoConfirmacion}
                    onChange={(event) => setCodigoConfirmacion(event.target.value.replace(/\D/g, ''))}
                    className="w-full border border-gray-200 focus:border-[#050758] rounded-xl px-4 py-3 text-xs tracking-[0.3em] focus:outline-none"
                  />
                </label>
              </>
            ) : (
              <p className="text-sm text-gray-600">
                ¿Deseas desactivar esta asignatura? Si confirmas, te enviaremos un código a tu correo para completar la desactivación.
              </p>
            )}
            {errorOperacion && (
              <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
                <p className="text-xs font-bold">{errorOperacion}</p>
              </div>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={cerrarDesactivacion}
                disabled={procesandoOperacion}
                className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold px-5 py-3 rounded-xl disabled:opacity-50"
              >
                Cancelar
              </button>
              {mensajeCodigo ? (
                <button
                  type="submit"
                  disabled={procesandoOperacion || codigoConfirmacion.length !== 6}
                  className="bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-5 py-3 rounded-xl disabled:opacity-50"
                >
                  {procesandoOperacion ? 'Desactivando...' : 'Confirmar desactivación'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void solicitarCodigo()}
                  disabled={procesandoOperacion}
                  className="bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-5 py-3 rounded-xl disabled:opacity-50"
                >
                  {procesandoOperacion ? 'Enviando código...' : 'Sí, desactivar'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

function convertirAsignatura(asignatura: AsignaturaApi): AsignaturaPrograma {
  return {
    id: String(asignatura.idAsignatura),
    nombre: asignatura.nombreAsignatura,
    codigo: asignatura.codigoAsignatura,
    unidadesValorativas: asignatura.unidadesValorativas,
    responsable: asignatura.responsable || 'Sin asignar',
    idFacultad: asignatura.idFacultad,
    facultad: asignatura.nombreFacultad || 'Sin facultad',
    idSede: asignatura.idSede,
    estado: asignatura.estado,
  };
}