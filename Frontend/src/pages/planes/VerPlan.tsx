import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AccionesDocumento } from '../../components/documento/AccionesDocumento';
import { Datos, Lista, Seccion, Subtitulo, Tabla, Texto } from '../../components/documento/Documento';
import { planAsignaturasApi, type AsignaturasDePlanApi } from '../../services/planAsignaturasApi';
import { planesApi, type PlanDetalleApi } from '../../services/planesApi';
import { crearTablaAbsorcion } from '../../utils/absorcion';

const MODALIDADES = {
  presencial: 'Presencial',
  semipresencial: 'Semipresencial',
  nopresencial: 'No presencial',
} as const;

const ESTADOS = {
  borrador: 'Borrador',
  en_revision: 'En revisión',
  aprobado: 'Aprobado',
  saliente_historico: 'Saliente histórico',
  desactivado: 'Desactivado',
} as const;

/** "2027-03-01T00:00:00" → "03/2027": la programación se registra por mes. */
const formatearMes = (fecha: string) => `${fecha.slice(5, 7)}/${fecha.slice(0, 4)}`;

const ordenarPorCiclo = <T extends { numeroCiclo: number; numeroOrden: number }>(asignaturas: T[]) =>
  [...asignaturas].sort((a, b) => a.numeroCiclo - b.numeroCiclo || a.numeroOrden - b.numeroOrden);

/** Elementos con nombre y descripción: perfiles, materiales, orientaciones... */
const Elementos: React.FC<{
  elementos?: { nombre: string | null; descripcion: string | null; imagen?: string | null }[];
}> = ({ elementos = [] }) => (
  elementos.length === 0 ? <Texto /> : (
    <div className="space-y-5">
      {elementos.map((elemento, indice) => (
        <div key={indice} className="space-y-1.5">
          <Subtitulo>{elemento.nombre?.trim() || `Elemento ${indice + 1}`}</Subtitulo>
          <Texto valor={elemento.descripcion} />
          {elemento.imagen && (
            <img src={elemento.imagen} alt={elemento.nombre ?? ''} className="max-w-full max-h-[22cm] mx-auto" />
          )}
        </div>
      ))}
    </div>
  )
);

export const VerPlan: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { planId } = useParams();
  const [detalle, setDetalle] = useState<PlanDetalleApi | null>(null);
  const [programa, setPrograma] = useState<AsignaturasDePlanApi | null>(null);
  const [error, setError] = useState('');

  const id = Number(planId);
  const idValido = Number.isInteger(id) && id > 0;

  useEffect(() => {
    if (!idValido) return;
    let vigente = true;
    Promise.all([planesApi.obtenerDetalles(id), planAsignaturasApi.obtener(id)])
      .then(([datosPlan, datosPrograma]) => {
        if (!vigente) return;
        setDetalle(datosPlan);
        setPrograma(datosPrograma);
        setError('');
      })
      .catch((causa: unknown) => {
        if (vigente) setError(causa instanceof Error ? causa.message : 'No se pudo cargar el plan.');
      });
    return () => { vigente = false; };
  }, [id, idValido]);

  if (!user) return null;
  if (!idValido || error) {
    return (
      <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3">
        <p className="text-xs font-bold">{error || 'El plan indicado no es válido.'}</p>
      </div>
    );
  }
  if (!detalle || !programa) return <p className="text-xs text-gray-500">Cargando plan de estudio...</p>;

  const { plan } = detalle;
  const nombre = plan.nombreCarrera || 'Plan de estudio';
  const completas = plan.seccionesCompletas?.length ?? 0;
  const faltantes = plan.seccionesTotal - completas;
  const porcentaje = Math.round((completas / plan.seccionesTotal) * 100);

  const objetivos = detalle.objetivosCarrera ?? [];
  const especificos = objetivos.filter((item) => item.tipo === 'especifico');
  const perfiles = detalle.perfilesCurriculares ?? [];
  const asignaturas = ordenarPorCiclo(programa.asignaturas);
  const nombresAsignaturas = new Map([
    ...programa.opcionesAsignaturas,
    ...programa.asignaturas,
  ].map((item) => [item.idAsignatura, item.nombreAsignatura]));
  const areas = [...new Set((detalle.actividades ?? []).map((item) => item.idArea))]
    .map((idArea) => (detalle.actividades ?? []).filter((item) => item.idArea === idArea));

  const generalidades: [string, string][] = [
    ['Título a otorgar', plan.tituloOtorgar?.trim() || 'Sin registrar'],
    ['Modalidad de entrega', MODALIDADES[plan.modalidad]],
    ['Sede', plan.nombreSede || 'Sin sede'],
    ['Facultad', plan.nombreFacultad || 'Sin facultad'],
    ['Ciclo de inicio', plan.cicloInicio],
    ['Ciclo de finalización', plan.cicloFin],
    ['Duración del ciclo', plan.duracionSemanas?.trim() || 'Sin registrar'],
    ['Asignaturas del plan', String(asignaturas.length)],
  ];

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => navigate('/planes')}
          className="inline-flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-[#050758] text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al listado
        </button>
      </div>

      <article id="documento-plan" className="bg-white rounded-2xl border border-gray-200/80 px-6 py-8 sm:px-12 sm:py-10 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-10">
        <header className="text-center space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Plan de estudio</p>
          <h2 className="text-3xl font-bold text-[#050758] tracking-tight break-words">{nombre}</h2>
          <p className="text-sm text-gray-500">
            Plan {plan.idPlan} · {plan.cicloInicio} a {plan.cicloFin} · {ESTADOS[plan.estadoPlan]}
          </p>
        </header>

        <Seccion numero={1} titulo="Generalidades de la carrera">
          <Datos datos={generalidades} />
          <Subtitulo>Requisitos de ingreso</Subtitulo>
          <Texto valor={plan.requisitosIngreso} />
        </Seccion>

        <Seccion numero={2} titulo="Fundamentación de la carrera">
          <Texto valor={plan.fundamentacion} />
        </Seccion>

        <Seccion numero={3} titulo="Justificación de la carrera">
          <Texto valor={plan.justificacion} />
        </Seccion>

        <Seccion numero={4} titulo="Objetivos de la carrera">
          <Subtitulo>Objetivo general</Subtitulo>
          <Texto valor={objetivos.find((item) => item.tipo === 'general')?.descripcionObjetivo} />
          <Subtitulo>Objetivos específicos</Subtitulo>
          <Lista textos={especificos.map((item) => item.descripcionObjetivo)} />
        </Seccion>

        <Seccion numero={5} titulo="Perfil de ingreso">
          <Elementos elementos={perfiles.flatMap((perfil) => perfil.perfilesIngreso)} />
        </Seccion>

        <Seccion numero={6} titulo="Perfil profesional">
          <Elementos elementos={perfiles.flatMap((perfil) => perfil.perfilesEgreso)} />
        </Seccion>

        <Seccion numero={7} titulo="Estructura y normativa curricular">
          <Subtitulo>Malla curricular</Subtitulo>
          {plan.imagenPensum
            ? <img src={plan.imagenPensum} alt="Malla curricular" className="max-w-full max-h-[22cm] mx-auto" />
            : <Texto />}
          <Subtitulo>Ciclo extraordinario</Subtitulo>
          <Texto valor={plan.asignaturasCicloExtraordinario} />
          <Subtitulo>Equivalencias de estudios en el extranjero</Subtitulo>
          <Texto valor={plan.ingresosEquivalenciasExtranjero} />
          <Subtitulo>Equivalencia de créditos y unidades valorativas</Subtitulo>
          <Texto valor={plan.equivalenciaCreditosUvs} />
        </Seccion>

        <Seccion numero={8} titulo="Programas de cada asignatura">
          <Tabla
            encabezados={['Ciclo', 'Código', 'Asignatura', 'Área de formación', 'UV', 'Prerrequisitos']}
            filas={asignaturas.map((item) => {
              const opcion = programa.opcionesAsignaturas.find((otra) => otra.idAsignatura === item.idAsignatura);
              return [
                String(item.numeroCiclo),
                item.codigoAsignatura,
                item.nombreAsignatura,
                item.areaFormacion,
                String(item.unidadesValorativas),
                [
                  ...item.idsPrerrequisitosAsignatura.map((otro) => nombresAsignaturas.get(otro) ?? 'Asignatura no disponible'),
                  ...(opcion?.prerrequisitosNoAsignatura ?? []),
                ].join(', '),
              ];
            })}
          />
        </Seccion>

        <Seccion numero={9} titulo="Materiales didácticos">
          <Elementos elementos={detalle.materialesDidacticos} />
        </Seccion>

        <Seccion numero={10} titulo="Servicio social y prácticas profesionales">
          <Texto valor={plan.servicioSocialPracticasProfesionales} />
        </Seccion>

        <Seccion numero={11} titulo="Orientaciones metodológicas">
          <Texto valor={plan.orientacionMetodologica} />
          {Boolean(detalle.orientacionesMetodologicas?.length) && (
            <Elementos elementos={detalle.orientacionesMetodologicas} />
          )}
        </Seccion>

        <Seccion numero={12} titulo="Evaluación de los aprendizajes">
          <Elementos elementos={detalle.evaluacionesAprendizaje} />
        </Seccion>

        <Seccion numero={13} titulo="Condiciones y requisitos de permanencia y graduación">
          <Texto valor={plan.requisitosPermanenciaGraduacion} />
          {Boolean(detalle.requisitosPermanenciaGraduacion?.length) && (
            <Elementos elementos={detalle.requisitosPermanenciaGraduacion} />
          )}
        </Seccion>

        <Seccion numero={14} titulo="Abordaje de temática de ley">
          <Tabla
            encabezados={['Temática', 'Legislación aplicable', 'Asignaturas vinculadas', 'Estrategias de abordaje']}
            filas={(detalle.tematicasLey ?? []).map((item) => [
              item.nombre ?? '',
              item.legislacion ?? '',
              item.asignaturas.map((otro) => nombresAsignaturas.get(otro) ?? 'Asignatura no disponible').join(', '),
              item.estrategias ?? '',
            ])}
          />
        </Seccion>

        <Seccion numero={15} titulo="Plan de absorción">
          <Subtitulo>Políticas de absorción</Subtitulo>
          <Texto valor={plan.politicasAbsorcion} />
          <Subtitulo>Equivalencias</Subtitulo>
          <Tabla
            encabezados={['Asignatura que absorbe (plan actual)', 'Asignatura absorbida (plan anterior)']}
            filas={crearTablaAbsorcion(detalle.asignaturas ?? [], (detalle.planesAbsorcion ?? []).map((item) => ({
              absorbe: item.asignatura.idAsignatura,
              absorbida: item.equivalente.idAsignaturaEquivalente,
              nombreAbsorbe: item.asignatura.nombreAsignatura,
              nombreAbsorbida: item.equivalente.nombreAsignatura,
            }))).map((fila) => [fila.actual, fila.anterior ?? '-'])}
          />
          <Subtitulo>Cambios y justificación</Subtitulo>
          <Texto valor={plan.justificacionAbsorcion} />
        </Seccion>

        <Seccion numero={16} titulo="Programación de actividades">
          {areas.length === 0 ? <Texto /> : areas.map((actividades) => (
            <div key={actividades[0].idArea} className="space-y-2">
              <Subtitulo>{actividades[0].nombreArea || 'Área sin nombre'}</Subtitulo>
              <Tabla
                encabezados={['Actividad', 'Inicio', 'Fin', 'Responsable', 'Observaciones']}
                filas={actividades.map((item) => [
                  item.nombreActividad ?? '',
                  formatearMes(item.fechaInicio),
                  formatearMes(item.fechaFin),
                  item.responsableImplementacion,
                  item.observacion ?? '',
                ])}
              />
            </div>
          ))}
        </Seccion>

        <Seccion numero={17} titulo="Matriz de congruencia">
          <Tabla
            encabezados={['Objetivo específico', 'Asignaturas que contribuyen', 'Competencias del diagnóstico']}
            filas={especificos.flatMap((objetivo) => objetivo.matricesCongruencia.map((matriz) => [
              objetivo.descripcionObjetivo,
              matriz.asignaturas.map((item) => item.nombreAsignatura).join(', '),
              matriz.competenciaDiagnostico,
            ]))}
          />
        </Seccion>

        {Boolean(detalle.referenciasBibliograficas?.length) && (
          <Seccion numero={18} titulo="Referencias bibliográficas">
            <Lista textos={[...new Set((detalle.referenciasBibliograficas ?? []).map((item) => item.referencia))]} />
          </Seccion>
        )}
      </article>

      <AccionesDocumento
        prepararReporte={async (fecha) => {
          const [datos, { crearReportePlan }] = await Promise.all([
            planesApi.obtenerReporte(plan.idPlan),
            import('../../reportes/planEstudio'),
          ]);
          return crearReportePlan(detalle, datos, fecha);
        }}
        onSalir={() => navigate('/planes')}
        motivoBloqueo={faltantes > 0
          ? `Podrás imprimir cuando el plan esté al 100%. Va al ${porcentaje}%: ${faltantes === 1 ? 'falta 1 sección' : `faltan ${faltantes} secciones`}.`
          : undefined}
      />
    </div>
  );
};
