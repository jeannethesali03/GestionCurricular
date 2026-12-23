import React, { useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Printer, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAsignaturaDetalle } from '../../hooks/useAsignaturaDetalle';
import { formatearDuracion } from '../../utils/duracion';

const MODALIDADES = {
  presencial: 'Presencial',
  semipresencial: 'Semipresencial',
  nopresencial: 'No presencial',
} as const;

type Tipografia = 'Arial' | 'Times New Roman';

const FUENTES: Record<Tipografia, string> = {
  Arial: 'Arial, Helvetica, sans-serif',
  'Times New Roman': '"Times New Roman", Times, serif',
};

// Al imprimir solo queda el documento: se ocultan el menú, el encabezado y los botones.
const estilosImpresion = (tipografia: Tipografia) => `
@media print {
  @page { margin: 2cm; }
  body *:not(:has(#documento-asignatura)):not(#documento-asignatura):not(#documento-asignatura *) { display: none !important; }
  body, body *:has(#documento-asignatura) {
    display: block !important; margin: 0 !important; padding: 0 !important;
    max-width: none !important; min-height: 0 !important; background: white !important;
  }
  #documento-asignatura { border: 0 !important; border-radius: 0 !important; box-shadow: none !important; padding: 0 !important; }
  #documento-asignatura, #documento-asignatura * { font-family: ${FUENTES[tipografia]} !important; }
  #documento-asignatura h3, #documento-asignatura h4 { break-after: avoid; }
  #documento-asignatura dl > div, #documento-asignatura li { break-inside: avoid; }
}`;

const Seccion: React.FC<{ numero: number; titulo: string; children: React.ReactNode }> = ({
  numero, titulo, children,
}) => (
  <section className="space-y-3">
    <h3 className="text-base font-bold text-[#050758] border-b border-gray-200 pb-2">
      {numero}. {titulo}
    </h3>
    {children}
  </section>
);

// Conserva los saltos de línea y espacios tal como los escribió el usuario.
const Texto: React.FC<{ valor?: string | null }> = ({ valor }) => (
  valor?.trim()
    ? <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap break-words">{valor}</p>
    : <p className="text-sm text-gray-400 italic">Sin información registrada.</p>
);

const Lista: React.FC<{ textos: string[] }> = ({ textos }) => (
  textos.length === 0 ? <Texto /> : (
    <ol className="list-decimal pl-5 space-y-2 text-sm text-gray-800 leading-relaxed">
      {textos.map((texto, indice) => (
        <li key={indice} className="whitespace-pre-wrap break-words">{texto}</li>
      ))}
    </ol>
  )
);

const Subtitulo: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h4 className="text-sm font-bold text-gray-900">{children}</h4>
);

export const VerAsignatura: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { detalle, cargando, error } = useAsignaturaDetalle();
  const [modalImprimirAbierto, setModalImprimirAbierto] = useState(false);
  const [tipografia, setTipografia] = useState<Tipografia>('Arial');

  if (!user) return null;
  if (cargando) return <p className="text-xs text-gray-500">Cargando asignatura...</p>;
  if (error || !detalle) {
    return (
      <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
        <p className="text-xs font-bold">{error || 'No se encontró la asignatura.'}</p>
      </div>
    );
  }

  const { asignatura } = detalle;
  const activa = detalle.estado === 'activo';
  const prerrequisitos = [
    ...detalle.prerrequisitos.map((item) => item.nombreAsignatura),
    ...detalle.prerrequisitosNoAsignatura.map((item) => item.nombre),
  ];
  const imprimir = () => {
    // El modal debe cerrarse y la letra aplicarse antes de abrir la impresión.
    flushSync(() => setModalImprimirAbierto(false));
    const tituloAnterior = document.title;
    document.title = `${asignatura.codigoAsignatura} - ${asignatura.nombreAsignatura}`;
    window.print();
    document.title = tituloAnterior;
  };

  const objetivosGenerales = detalle.objetivos.filter((item) => item.tipo === 'general');
  const objetivosEspecificos = detalle.objetivos.filter((item) => item.tipo === 'especifico');

  const generalidades: [string, string][] = [
    ['Código', asignatura.codigoAsignatura],
    ['Área de formación', asignatura.areaFormacion],
    ['Sede', asignatura.nombreSede || 'Sin sede'],
    ['Facultad', asignatura.nombreFacultad || 'Sin facultad'],
    ['Modalidad', MODALIDADES[asignatura.modalidad]],
    ['Prerrequisito', prerrequisitos.join(', ') || 'Sin prerrequisito'],
    ['Horas por ciclo', String(asignatura.horasCiclo)],
    ['Horas teóricas por semana', String(asignatura.horasSemana)],
    ['Horas prácticas por semana', String(asignatura.horasPracticas)],
    ['Duración del ciclo en semanas', String(asignatura.duracionCicloSemana)],
    ['Duración de la hora clase', formatearDuracion(asignatura.duracionHoraClase)],
    ['Unidades valorativas', String(asignatura.unidadesValorativas)],
    ['Planes de estudio', detalle.planes
      .map((plan) => `${plan.nombreCarrera} (${plan.cicloInicio} - ${plan.cicloFin})`)
      .join(', ') || 'Sin plan vinculado'],
    ['Responsables', detalle.participantes
      .map((participante) => participante.nombreCompleto)
      .join(', ') || 'Sin asignar'],
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <style>{estilosImpresion(tipografia)}</style>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => navigate('/asignaturas')}
          className="inline-flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-[#050758] text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al catálogo
        </button>
      </div>

      <article id="documento-asignatura" className="bg-white rounded-2xl border border-gray-200/80 px-6 py-8 sm:px-12 sm:py-10 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-10">
        <header className="text-center space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Programa de asignatura</p>
          <h2 className="text-3xl font-bold text-[#050758] tracking-tight break-words">
            {asignatura.nombreAsignatura}
          </h2>
          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${activa ? 'text-emerald-700' : 'text-gray-400'}`}>
            <span className={`w-2 h-2 rounded-full ${activa ? 'bg-emerald-600' : 'bg-gray-300'}`} />
            {activa ? 'Activo' : 'Inactivo'}
          </span>
        </header>

        <Seccion numero={1} titulo="Generalidades">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
            {generalidades.map(([etiqueta, valor]) => (
              <div key={etiqueta} className="flex justify-between gap-4 py-2 border-b border-gray-100 text-sm">
                <dt className="text-gray-500 shrink-0">{etiqueta}</dt>
                <dd className="font-medium text-gray-900 text-right break-words min-w-0">{valor}</dd>
              </div>
            ))}
          </dl>
        </Seccion>

        <Seccion numero={2} titulo="Descripción">
          <Texto valor={asignatura.descripcionAsignatura} />
        </Seccion>

        <Seccion numero={3} titulo="Objetivos de la asignatura">
          <Subtitulo>Objetivo general</Subtitulo>
          {objetivosGenerales.length === 0
            ? <Texto />
            : objetivosGenerales.map((item) => (
              <Texto key={item.idObjetivoAsignatura} valor={item.descripcionObjetivo} />
            ))}
          <Subtitulo>Objetivos específicos</Subtitulo>
          <Lista textos={objetivosEspecificos.map((item) => item.descripcionObjetivo)} />
        </Seccion>

        <Seccion numero={4} titulo="Unidades didácticas y contenido">
          {detalle.unidadesDidacticas.length === 0 ? <Texto /> : (
            <div className="space-y-8">
              {detalle.unidadesDidacticas.map((unidad, indice) => (
                <div key={unidad.idUnidadDidactica} className="space-y-3">
                  <Subtitulo>Unidad {indice + 1}: {unidad.nombre}</Subtitulo>
                  <div>
                    <p className="text-xs font-bold text-gray-500 mb-1">Objetivo</p>
                    <Texto valor={unidad.objetivo} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-gray-500 mb-1">Contenidos</p>
                    {unidad.contenidos.length === 0 ? <Texto /> : (
                      <ol className="space-y-3">
                        {unidad.contenidos.map((contenido, indiceContenido) => (
                          <li key={contenido.idContenido} className="flex gap-3 text-sm text-gray-800 leading-relaxed">
                            <span className="font-semibold shrink-0">{indice + 1}.{indiceContenido + 1}</span>
                            <div className="min-w-0 space-y-1">
                              <p className="whitespace-pre-wrap break-words">{contenido.nombre}</p>
                              {contenido.descripcion?.trim() && (
                                <p className="whitespace-pre-wrap break-words text-gray-600">{contenido.descripcion}</p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Seccion>

        <Seccion numero={5} titulo="Estrategia metodológica">
          <Texto valor={asignatura.estrategiaMetodologica} />
        </Seccion>

        <Seccion numero={6} titulo="Evaluación">
          <Texto valor={asignatura.evaluacion} />
        </Seccion>

        <Seccion numero={7} titulo="Referencias bibliográficas">
          <Subtitulo>Referencias</Subtitulo>
          <Lista textos={detalle.referenciasBibliograficas.map((item) => item.referencia)} />
          <Subtitulo>Fuentes electrónicas</Subtitulo>
          <Lista textos={detalle.fuentesElectronicas.map((item) => item.referencia)} />
        </Seccion>
      </article>

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => navigate('/asignaturas')}
          className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold px-5 py-3 rounded-xl shadow-sm transition cursor-pointer"
        >
          Salir
        </button>
        <button
          type="button"
          onClick={() => setModalImprimirAbierto(true)}
          className="inline-flex items-center gap-2 bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-6 py-3 rounded-xl shadow-sm transition cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Imprimir
        </button>
      </div>

      {modalImprimirAbierto && (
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
                <p className="text-xs text-gray-500 mt-1">¿Con qué tipo de letra quieres el reporte?</p>
              </div>
              <button
                type="button"
                onClick={() => setModalImprimirAbierto(false)}
                aria-label="Cerrar"
                className="text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(Object.keys(FUENTES) as Tipografia[]).map((opcion) => (
                <button
                  key={opcion}
                  type="button"
                  aria-pressed={tipografia === opcion}
                  onClick={() => setTipografia(opcion)}
                  style={{ fontFamily: FUENTES[opcion] }}
                  className={`px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer border ${
                    tipografia === opcion
                      ? 'border-[#050758] text-[#050758] bg-[#050758]/5'
                      : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {opcion}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalImprimirAbierto(false)}
                className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-bold px-5 py-3 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={imprimir}
                className="bg-[#050758] hover:bg-[#090c7a] text-white text-xs font-bold px-5 py-3 rounded-xl cursor-pointer"
              >
                Imprimir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
