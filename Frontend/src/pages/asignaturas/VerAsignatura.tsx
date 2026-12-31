import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AccionesDocumento } from '../../components/documento/AccionesDocumento';
import { Datos, Lista, Seccion, Subtitulo, Texto } from '../../components/documento/Documento';
import { useAsignaturaDetalle } from '../../hooks/useAsignaturaDetalle';
import { formatearDuracion } from '../../utils/duracion';

const MODALIDADES = {
  presencial: 'Presencial',
  semipresencial: 'Semipresencial',
  nopresencial: 'No presencial',
} as const;

export const VerAsignatura: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { detalle, cargando, error } = useAsignaturaDetalle();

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
          <Datos datos={generalidades} />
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

      <AccionesDocumento
        prepararReporte={async () => {
          const { crearReporteAsignatura } = await import('../../reportes/programaAsignatura');
          return crearReporteAsignatura(detalle);
        }}
        onSalir={() => navigate('/asignaturas')}
      />
    </div>
  );
};
