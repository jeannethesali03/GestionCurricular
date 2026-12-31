import React, { useEffect, useState } from 'react';
import { Eye, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SinAcceso } from '../../components/asignaciones/SinAcceso';
import { EtiquetaTipoCambio } from '../../components/auditoria/EtiquetaTipoCambio';
import { ModalDetalleCambio } from '../../components/modals/ModalDetalleCambio';
import {
  registroCambiosApi,
  TIPOS_CAMBIO,
  type FiltrosRegistroCambios,
  type RegistroCambioApi,
} from '../../services/registroCambiosApi';
import { formatearFecha, formatearHora } from '../../utils/fecha';

const TAMANO_PAGINA = 15;
const SIN_FILTROS: FiltrosRegistroCambios = { usuario: '', titulo: '', tipo: '', desde: '', hasta: '' };

const ROLES: Record<string, string> = {
  SUPER_USUARIO: 'Superusuario',
  ADMINISTRADOR: 'Administrador',
  USUARIO: 'Usuario estándar',
  USUARIO_ESTANDAR: 'Usuario estándar',
};

const CASILLA = 'border border-gray-200 rounded-xl px-3.5 py-2 flex flex-col justify-center';
const ETIQUETA = 'text-[10px] font-medium text-gray-400';
const CONTROL = 'w-full text-xs font-medium text-gray-800 bg-transparent mt-0.5 focus:outline-none cursor-pointer';

export const RegistroCambios: React.FC = () => {
  const { user } = useAuth();
  const esSuperUsuario = user?.rol === 'SUPER_USUARIO';

  const [filtros, setFiltros] = useState(SIN_FILTROS);
  const [pagina, setPagina] = useState(1);
  const [registros, setRegistros] = useState<RegistroCambioApi[]>([]);
  const [total, setTotal] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [seleccionado, setSeleccionado] = useState<RegistroCambioApi | null>(null);

  useEffect(() => {
    if (!esSuperUsuario) return;
    let vigente = true;
    // Se espera a que termine de escribir antes de consultar.
    const espera = window.setTimeout(() => {
      registroCambiosApi.listar(filtros, pagina, TAMANO_PAGINA)
        .then((datos) => {
          if (!vigente) return;
          setRegistros(datos.registros);
          setTotal(datos.total);
          setError('');
        })
        .catch((causa: unknown) => {
          if (vigente) setError(causa instanceof Error ? causa.message : 'No se pudo cargar el registro de cambios.');
        })
        .finally(() => { if (vigente) setCargando(false); });
    }, 300);
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
  }, [esSuperUsuario, filtros, pagina]);

  if (!user || !esSuperUsuario) return <SinAcceso />;

  const filtrar = (cambio: Partial<FiltrosRegistroCambios>) => {
    setFiltros((actuales) => ({ ...actuales, ...cambio }));
    setPagina(1);
  };
  const hayFiltros = Object.values(filtros).some(Boolean);
  const totalPaginas = Math.max(1, Math.ceil(total / TAMANO_PAGINA));

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div>
        <h2 className="text-3xl font-bold text-[#050758] tracking-tight">Registro de cambios en el sistema</h2>
        <p className="text-sm text-gray-500 mt-1">Quién modificó cada dato, cuándo lo hizo y qué contenía antes.</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <label className={`${CASILLA} lg:col-span-2`}>
            <span className={ETIQUETA}>Usuario</span>
            <input
              type="text"
              maxLength={150}
              value={filtros.usuario}
              onChange={(e) => filtrar({ usuario: e.target.value })}
              placeholder="Nombre o correo"
              className="w-full text-xs text-gray-800 placeholder-gray-400 mt-0.5 focus:outline-none"
            />
          </label>

          <label className={`${CASILLA} lg:col-span-3`}>
            <span className={ETIQUETA}>Dónde fue el cambio</span>
            <span className="flex items-center gap-2 mt-0.5">
              <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <input
                type="text"
                maxLength={200}
                value={filtros.titulo}
                onChange={(e) => filtrar({ titulo: e.target.value })}
                placeholder="Sección, plan, asignatura o facultad"
                className="w-full text-xs text-gray-800 placeholder-gray-400 focus:outline-none"
              />
            </span>
          </label>

          <label className={`${CASILLA} lg:col-span-2`}>
            <span className={ETIQUETA}>Tipo de cambio</span>
            <select value={filtros.tipo} onChange={(e) => filtrar({ tipo: e.target.value })} className={CONTROL}>
              <option value="">Todos</option>
              {TIPOS_CAMBIO.map((tipo) => <option key={tipo} value={tipo}>{tipo}</option>)}
            </select>
          </label>

          <label className={`${CASILLA} lg:col-span-2`}>
            <span className={ETIQUETA}>Desde</span>
            <input
              type="date"
              value={filtros.desde}
              max={filtros.hasta || undefined}
              onChange={(e) => filtrar({ desde: e.target.value })}
              className={CONTROL}
            />
          </label>

          <label className={`${CASILLA} lg:col-span-2`}>
            <span className={ETIQUETA}>Hasta</span>
            <input
              type="date"
              value={filtros.hasta}
              min={filtros.desde || undefined}
              onChange={(e) => filtrar({ hasta: e.target.value })}
              className={CONTROL}
            />
          </label>

          <button
            type="button"
            onClick={() => filtrar(SIN_FILTROS)}
            disabled={!hayFiltros}
            className="lg:col-span-1 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold py-3 px-2 rounded-xl transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Borrar
          </button>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
            <p className="text-xs font-bold">{error}</p>
          </div>
        )}

        <div className="overflow-x-auto border border-gray-200/80 rounded-xl">
          <table className="w-full min-w-[960px] text-left border-collapse">
            <thead>
              <tr className="bg-[#F3F4F8] text-gray-500 text-[11px] font-semibold border-b border-gray-200/80">
                <th className="py-3.5 px-5">Usuario</th>
                <th className="py-3.5 px-3">Tipo de cambio</th>
                <th className="py-3.5 px-3 w-[26%]">Título del cambio</th>
                <th className="py-3.5 px-3 w-[18%]">Cambio nuevo</th>
                <th className="py-3.5 px-3 w-[18%]">Contenido anterior</th>
                <th className="py-3.5 px-3 whitespace-nowrap">Fecha y hora</th>
                <th className="py-3.5 px-4 text-center">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs">
              {cargando || registros.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400">
                    {cargando
                      ? 'Cargando registro de cambios...'
                      : hayFiltros
                        ? 'Ningún cambio coincide con los filtros.'
                        : 'Aún no se ha registrado ningún cambio.'}
                  </td>
                </tr>
              ) : registros.map((registro) => (
                <tr key={registro.idRegistroCambio} className="hover:bg-gray-50/70 transition align-top">
                  <td className="py-4 px-5">
                    <p className="font-bold text-gray-900">{registro.nombreUsuario}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      {ROLES[registro.rolUsuario ?? ''] ?? registro.rolUsuario}
                    </p>
                  </td>
                  <td className="py-4 px-3"><EtiquetaTipoCambio tipo={registro.tipoCambio} /></td>
                  <td className="py-4 px-3 text-gray-800 font-medium break-words">{registro.tituloCambio}</td>
                  <td className="py-4 px-3 text-gray-700">
                    <p className="line-clamp-2 break-words">{registro.datoNuevo}</p>
                  </td>
                  <td className="py-4 px-3 text-gray-500">
                    <p className="line-clamp-2 break-words">{registro.datoAnterior}</p>
                  </td>
                  <td className="py-4 px-3 text-gray-600 whitespace-nowrap">
                    <p>{formatearFecha(registro.fechaHora)}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">{formatearHora(registro.fechaHora)}</p>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => setSeleccionado(registro)}
                      title="Ver detalle"
                      aria-label={`Ver detalle: ${registro.tituloCambio}`}
                      className="text-[#050758] hover:bg-[#F2F4FB] p-2 rounded-lg transition cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <p className="text-xs text-gray-400">Mostrando {registros.length} de {total} registros</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPagina(pagina - 1)}
              disabled={pagina <= 1}
              className="px-3.5 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Anterior
            </button>
            <span className="text-xs font-bold text-[#050758]">Página {pagina} de {totalPaginas}</span>
            <button
              type="button"
              onClick={() => setPagina(pagina + 1)}
              disabled={pagina >= totalPaginas}
              className="px-3.5 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>

      {seleccionado && <ModalDetalleCambio registro={seleccionado} onCerrar={() => setSeleccionado(null)} />}
    </div>
  );
};
