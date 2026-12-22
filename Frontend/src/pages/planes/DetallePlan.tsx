import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ModalDescargarReporteWord } from '../../components/modals/ModalDescargarReporteWord';
import { planesApi, type PlanEstudioApi } from '../../services/planesApi';

export interface SeccionPlan {
  id: string;
  numero: string;
  titulo: string;
  descripcion: string;
  estado: 'Completa' | 'Pendiente';
  ruta: string;
}

export const DetallePlan: React.FC = () => {
  const { planId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  // Estado para controlar la apertura del modal de descarga
  const [modalReporteAbierto, setModalReporteAbierto] = useState(false);
  const [plan, setPlan] = useState<PlanEstudioApi | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [bloqueos, setBloqueos] = useState<Record<string, string>>({});
  const [secciones, setSecciones] = useState<SeccionPlan[]>([
    { id: '01', numero: 'SECCIÓN 01', titulo: 'Generalidades de la carrera', descripcion: '6 campos · Datos académicos', estado: 'Completa', ruta: 'generalidades-carrera' },
    { id: '02', numero: 'SECCIÓN 02', titulo: 'Fundamentación de la carrera', descripcion: 'Marco institucional y pedagógico', estado: 'Completa', ruta: 'fundamentacion' },
    { id: '03', numero: 'SECCIÓN 03', titulo: 'Justificación de la carrera', descripcion: 'Pertinencia social y profesional', estado: 'Completa', ruta: 'justificacion' },
    { id: '04', numero: 'SECCIÓN 04', titulo: 'Objetivos de la carrera', descripcion: 'Objetivo general y 3 específicos', estado: 'Completa', ruta: 'objetivos-carrera' },
    { id: '05', numero: 'SECCIÓN 05', titulo: 'Perfil de ingreso', descripcion: '3 capacidades de ingreso', estado: 'Completa', ruta: 'perfil-ingreso' },
    { id: '06', numero: 'SECCIÓN 06', titulo: 'Perfil profesional', descripcion: '3 ámbitos profesionales', estado: 'Completa', ruta: 'perfil-profesional' },
    { id: '07', numero: 'SECCIÓN 07', titulo: 'Estructura y normativa curricular', descripcion: 'Malla, ciclo y equivalencias', estado: 'Completa', ruta: 'estructura-curricular' },
    { id: '08', numero: 'SECCIÓN 08', titulo: 'Programas de cada asignatura', descripcion: '6 programas vinculados', estado: 'Completa', ruta: 'programas-asignatura' },
    { id: '09', numero: 'SECCIÓN 09', titulo: 'Materiales didácticos', descripcion: 'Recursos para el aprendizaje', estado: 'Completa', ruta: 'materiales' },
    { id: '10', numero: 'SECCIÓN 10', titulo: 'Servicio social y prácticas profesionales', descripcion: 'Vinculación y práctica profesional', estado: 'Completa', ruta: 'practicas' },
    { id: '11', numero: 'SECCIÓN 11', titulo: 'Orientaciones metodológicas', descripcion: 'Enfoque y orientaciones', estado: 'Completa', ruta: 'orientaciones' },
    { id: '12', numero: 'SECCIÓN 12', titulo: 'Evaluación de los aprendizajes', descripcion: 'Criterios e instrumentos', estado: 'Completa', ruta: 'evaluacion-aprendizajes' },
    { id: '13', numero: 'SECCIÓN 13', titulo: 'Condiciones y requisitos de permanencia y graduación', descripcion: 'Trayectoria y titulación', estado: 'Completa', ruta: 'permanencia' },
    { id: '14', numero: 'SECCIÓN 14', titulo: 'Abordaje de temática de ley', descripcion: 'Legislación y transversalidad', estado: 'Completa', ruta: 'tematica-ley' },
    { id: '15', numero: 'SECCIÓN 15', titulo: 'Plan de absorción', descripcion: 'Políticas y equivalencias internas', estado: 'Completa', ruta: 'plan-absorcion' },
    { id: '16', numero: 'SECCIÓN 16', titulo: 'Programación de actividades', descripcion: '2 áreas · 5 actividades', estado: 'Completa', ruta: 'programacion-actividades' },
    { id: '17', numero: 'SECCIÓN 17', titulo: 'Matriz de congruencia', descripcion: '3 objetivos · 6 asignaturas', estado: 'Completa', ruta: 'matriz-congruencia' },
  ]);
  const id = Number(planId);
  const planIdValido = Number.isInteger(id) && id > 0;

  useEffect(() => {
    if (!planIdValido) return;
    let vigente = true;
    const cargar = async () => {
      try {
        const resultado = await planesApi.obtenerDetalles(id);
        if (!vigente) return;
        const planActual = resultado.plan;
        setPlan(planActual);

        const completas: Record<string, boolean> = {
          'generalidades-carrera': Boolean(planActual.tituloOtorgar?.trim() && planActual.requisitosIngreso?.trim()),
          fundamentacion: Boolean(planActual.fundamentacion?.trim()),
          justificacion: Boolean(planActual.justificacion?.trim()),
          'objetivos-carrera': Array.isArray(resultado.objetivosCarrera) && resultado.objetivosCarrera.length > 0,
          'perfil-ingreso': (resultado.perfilesCurriculares ?? []).some((perfil) => perfil.perfilesIngreso.length > 0),
          'perfil-profesional': (resultado.perfilesCurriculares ?? []).some((perfil) => perfil.perfilesEgreso.length > 0),
          'estructura-curricular': Boolean(planActual.imagenPensum || planActual.asignaturasCicloExtraordinario),
          'programas-asignatura': Array.isArray((resultado as Record<string, unknown>).asignaturas) && ((resultado as Record<string, unknown>).asignaturas as unknown[]).length > 0,
          materiales: Array.isArray(resultado.materialesDidacticos) && resultado.materialesDidacticos.length > 0,
          practicas: Boolean(planActual.servicioSocialPracticasProfesionales?.trim()),
          orientaciones: Boolean(planActual.orientacionMetodologica?.trim()) || (Array.isArray(resultado.orientacionesMetodologicas) && resultado.orientacionesMetodologicas.length > 0),
          'evaluacion-aprendizajes': (resultado.evaluacionesAprendizaje ?? []).length > 0,
          permanencia: Boolean(planActual.requisitosPermanenciaGraduacion?.trim()) || (Array.isArray(resultado.requisitosPermanenciaGraduacion) && resultado.requisitosPermanenciaGraduacion.length > 0),
          'tematica-ley': (resultado.tematicasLey ?? []).length > 0,
          'plan-absorcion': Boolean(planActual.politicasAbsorcion?.trim()),
          'programacion-actividades': Array.isArray(resultado.actividades) && resultado.actividades.length > 0,
          'matriz-congruencia': Array.isArray(resultado.matricesCongruencia) && resultado.matricesCongruencia.length > 0,
        };
        setSecciones((actuales) => actuales.map((seccion) => ({
          ...seccion,
          estado: completas[seccion.ruta] ? 'Completa' : 'Pendiente',
        })));
        setErrorCarga('');
      } catch (error) {
        if (vigente) setErrorCarga(error instanceof Error ? error.message : 'No se pudo cargar el plan.');
      } finally {
        if (vigente) setCargando(false);
      }
    };
    void cargar();
    const actualizarBloqueos = () => {
      planesApi.obtenerBloqueos(id)
        .then((resultado) => { if (vigente) setBloqueos(resultado); })
        .catch(() => {});
    };
    actualizarBloqueos();
    const intervalo = window.setInterval(actualizarBloqueos, 5000);
    return () => {
      vigente = false;
      window.clearInterval(intervalo);
    };
  }, [planId, planIdValido, id]);

  // Bloqueo total anti-retorno a edición desde el detalle
  useEffect(() => {
    // Al entrar al detalle, empujamos un estado limpio
    window.history.pushState(null, '', window.location.href);

    const bloquearRetornoAEdicion = () => {
      // Si intentan usar las flechas del navegador para regresar al formulario de edición cerrado
      const enEdicionActiva = sessionStorage.getItem('en_modo_edicion_activo') === 'true';
      if (enEdicionActiva) {
        // Mantenemos al usuario firmemente en el detalle reenviándolo a la misma ruta
        window.history.pushState(null, '', window.location.href);
      }
    };

    window.addEventListener('popstate', bloquearRetornoAEdicion);
    return () => window.removeEventListener('popstate', bloquearRetornoAEdicion);
  }, []);

  if (!user) return null;
  if (planIdValido && cargando) return <p className="text-xs text-gray-500">Cargando plan de estudio...</p>;
  if (!planIdValido || errorCarga || !plan) {
    return (
      <div className="max-w-2xl mx-auto p-12 text-center space-y-4 bg-white rounded-2xl border border-gray-200 mt-16 shadow-sm">
        <p className="text-6xl font-extrabold text-[#050758]">404</p>
        <h2 className="text-2xl font-bold text-gray-900">Página no encontrada</h2>
        <p className="text-xs text-gray-500">{!planIdValido ? 'El plan indicado no es válido.' : errorCarga || 'No tienes acceso a este plan.'}</p>
      </div>
    );
  }

  // Cálculo de completitud
  const totalSecciones = secciones.length;
  const completadas = secciones.filter((s) => s.estado === 'Completa').length;
  const porcentaje = Math.round((completadas / totalSecciones) * 100);
  const es100Porciento = porcentaje === 100;

  const handleCardClick = (ruta: string) => {
    if (bloqueos[ruta]) return;
    navigate(`/planes/${planId || 'ISI-2027'}/${ruta}`);
  };

  const handleDescargarReporte = () => {
    if (!es100Porciento) return;
    setModalReporteAbierto(true);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Encabezado del Plan */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-bold text-[#050758] tracking-tight">
              {plan.nombreCarrera || 'Plan de estudio'}
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-700 bg-gray-100 px-3 py-1 rounded-full">
              <span className="w-2 h-2 rounded-full bg-gray-500" />
              Borrador
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1 font-medium">
            {plan.nombreSede || 'Sede'} · {plan.nombreFacultad || 'Facultad'} · Plan {plan.idPlan}
          </p>
        </div>
      </div>

      {/* Tarjeta de Completitud del Plan y Barra de Progreso */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              ESTADO DEL EXPEDIENTE
            </p>
            <h3 className="text-sm font-bold text-gray-900">Completitud del plan</h3>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-3xl font-extrabold text-[#050758]">{porcentaje}%</span>
            <span className="text-xs font-medium text-gray-500">
              {completadas} de {totalSecciones} secciones completas
            </span>
          </div>
        </div>

        {/* Barra de Progreso Dinámica */}
        <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
          <div
            className="bg-[#8CB83C] h-full rounded-full transition-all duration-500"
            style={{ width: `${porcentaje}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-gray-400 pt-1">
          <span>Coordinación Académica: <strong>Carlos Ruiz</strong> (Colaboradores: Lucía, Diego y Ana)</span>
          <span className="font-semibold text-[#050758]">Módulo Planes / Expediente Curricular</span>
        </div>
      </div>

      {/* Listado de Secciones del Plan de Estudio */}
      <div className="space-y-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900">
            Secciones del plan de estudio
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {totalSecciones} secciones · Selecciona una para editar
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {secciones.map((sec) => {
            const esCompleta = sec.estado === 'Completa';
            const usuarioBloqueo = bloqueos[sec.ruta];
            return (
              <div
                key={sec.id}
                onClick={() => handleCardClick(sec.ruta)}
                aria-disabled={Boolean(usuarioBloqueo)}
                className={`bg-white rounded-2xl border border-gray-200/80 p-5 shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col justify-between space-y-4 transition ${usuarioBloqueo ? 'cursor-not-allowed opacity-60' : 'hover:border-[#050758] hover:shadow-md cursor-pointer group'}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{sec.numero}</span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-gray-900 group-hover:text-[#050758] transition">
                    {sec.titulo}
                  </h4>
                  <p className={`text-xs mt-1 ${usuarioBloqueo ? 'text-amber-700 font-semibold' : 'text-gray-500'}`}>
                    {usuarioBloqueo
                      ? `Vista bloqueada porque está siendo editada por "${usuarioBloqueo}".`
                      : sec.descripcion}
                  </p>
                </div>

                <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${usuarioBloqueo ? 'text-amber-700' : esCompleta ? 'text-emerald-700' : 'text-gray-500'}`}>
                    <span className={`w-2 h-2 rounded-full ${usuarioBloqueo ? 'bg-amber-600' : esCompleta ? 'bg-emerald-600' : 'bg-gray-400'}`} />
                    {usuarioBloqueo ? 'Bloqueada' : sec.estado}
                  </span>

                  {!usuarioBloqueo && (
                    <span className="text-xs text-[#050758] font-semibold group-hover:underline">
                      Editar
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECCIÓN INFERIOR: REPORTE INSTITUCIONAL */}
      <div className="bg-white rounded-2xl border border-gray-200/80 p-6 shadow-[0_1px_3px_rgba(0,0,0,0.02)] space-y-4">
        <div>
          <h3 className="text-base font-bold text-gray-900">Reporte institucional</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {es100Porciento 
              ? 'El expediente está completo y listo para la exportación institucional.' 
              : 'Completa las 17 secciones para habilitar el reporte institucional.'}
          </p>
        </div>

        {/* Alerta dinámica según el estado del 100% */}
        {!es100Porciento ? (
          <div className="bg-[#050758] text-white rounded-xl px-4 py-3.5 flex items-center justify-between">
            <p className="text-xs font-medium">
              Falta sección 17: Matriz de congruencia. Asigna materias a los objetivos específicos 2 y 3 para habilitar la descarga.
            </p>
          </div>
        ) : (
          <div className="bg-[#8CB83C]/20 border border-[#8CB83C]/60 text-[#2D5A1E] rounded-xl px-4 py-3.5 flex items-center justify-between">
            <p className="text-xs font-bold">
              ¡Todas las secciones están completas! El plan se encuentra listo para descargar.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-gray-400">
            {es100Porciento 
              ? 'Haz clic en el botón para previsualizar y descargar el documento.' 
              : 'El botón de descarga se habilitará automáticamente al alcanzar el 100%.'}
          </p>

          <button
            type="button"
            disabled={!es100Porciento}
            onClick={handleDescargarReporte}
            className={`text-xs font-bold px-6 py-3 rounded-xl shadow-sm transition ${
              es100Porciento
                ? 'bg-[#050758] hover:bg-[#090c7a] text-white cursor-pointer shadow-md'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
          >
            Descargar Reporte Word
          </button>
        </div>
      </div>

      {/* Instancia del Modal de Descarga de Reporte Word */}
      <ModalDescargarReporteWord
        isOpen={modalReporteAbierto}
        onClose={() => setModalReporteAbierto(false)}
        planNombre="Ingeniería en Sistemas"
        planCodigo={planId || 'ISI-2027'}
      />
    </div>
  );
};