import { API_BASE_URL, authHeaders } from '../config/api';

export interface PlanEstudioApi {
  idPlan: number;
  idCarrera: number;
  nombreCarrera: string | null;
  nombreFacultad: string | null;
  nombreSede: string | null;
  modalidad: 'presencial' | 'nopresencial' | 'semipresencial';
  cicloInicio: string;
  cicloFin: string;
  duracionSemanas: string | null;
  fechaAprobacion: string | null;
  estadoPlan: 'borrador' | 'en_revision' | 'aprobado' | 'saliente_historico' | 'desactivado';
  imagenPensum: string | null;
  fundamentacion: string | null;
  justificacion: string | null;
  diagnostico: string | null;
  politicasImplementacion: string | null;
  tituloOtorgar: string | null;
  requisitosIngreso: string | null;
  requisitosServicioSocial: string | null;
  requisitosPermanenciaGraduacion: string | null;
  asignaturasCicloExtraordinario: string | null;
  ingresosEquivalenciasExtranjero: string | null;
  equivalenciaCreditosUvs: string | null;
  politicasAbsorcion: string | null;
  justificacionAbsorcion: string | null;
  servicioSocialPracticasProfesionales: string | null;
  orientacionMetodologica: string | null;
  asignados?: string[] | null;
  /** Rutas de las secciones con contenido. Solo en el listado y en el detalle. */
  seccionesCompletas?: string[] | null;
  seccionesTotal: number;
  asignaturasVinculadas: number;
}

export interface PlanDetalleApi {
  plan: PlanEstudioApi;
  asignaturas?: {
    idAsignatura: number;
    codigoAsignatura: string;
    nombreAsignatura: string;
    numeroCiclo: number;
    numeroOrden: number;
  }[];
  asignaturasFacultad?: {
    idAsignatura: number;
    codigoAsignatura: string;
    nombreAsignatura: string;
  }[];
  tematicasLey?: {
    nombre: string | null;
    legislacion: string | null;
    estrategias: string | null;
    asignaturas: number[];
  }[];
  actividades?: {
    idActividad: number;
    idArea: number;
    nombreArea: string | null;
    nombreActividad: string | null;
    fechaInicio: string;
    fechaFin: string;
    responsableImplementacion: string;
    observacion: string | null;
  }[];
  orientacionesMetodologicas?: { nombre: string | null; descripcion: string | null }[];
  requisitosPermanenciaGraduacion?: { nombre: string | null; descripcion: string | null }[];
  evaluacionesAprendizaje?: { nombre: string | null; descripcion: string | null }[];
  materialesDidacticos?: {
    nombre: string | null;
    descripcion: string | null;
    imagen: string | null;
  }[];
  perfilesCurriculares?: {
    perfilesIngreso: { nombre: string | null; descripcion: string }[];
    perfilesEgreso: { nombre: string | null; descripcion: string }[];
  }[];
  planesAbsorcion?: {
    asignatura: { idAsignatura: number; nombreAsignatura: string };
    equivalente: { idAsignaturaEquivalente: number; nombreAsignatura: string };
  }[];
  objetivosCarrera?: {
    idObjetivoCarrera: number;
    tipo: string;
    descripcionObjetivo: string;
    matricesCongruencia: {
      idMatrizCongruencia: number;
      competenciaDiagnostico: string;
      asignaturas: { idAsignatura: number; codigoAsignatura: string; nombreAsignatura: string }[];
    }[];
  }[];
  matricesCongruencia?: {
    idMatrizCongruencia: number;
    idObjetivoCarrera: number;
    competenciaDiagnostico: string;
    asignaturas: { idAsignatura: number; nombreAsignatura: string }[];
  }[];
  matricesCambios?: {
    cambio: string | null;
    planVigente: string | null;
    planActualizado: string | null;
    justificacion: string | null;
  }[];
  referenciasBibliograficas?: {
    seccion: string | null;
    referencia: string;
    fragmentoTextoAsociado: string | null;
  }[];
  [key: string]: unknown;
}

/** Lo que el reporte impreso necesita además del detalle del plan. */
export interface ReportePlanApi {
  especialistas: {
    nombreCompleto: string;
    gradoAcademico: string;
    experienciaEducacionSuperior: number;
    participaEnPlan: boolean;
    asignaturas: string[];
  }[];
  /** En el orden del plan: por ciclo y por orden dentro del ciclo. */
  asignaturas: {
    idAsignatura: number;
    numeroCiclo: number;
    codigoAsignatura: string;
    nombreAsignatura: string;
    areaFormacion: string;
    modalidad: 'presencial' | 'semipresencial' | 'nopresencial';
    horasCiclo: number;
    horasSemana: number;
    horasPracticas: number;
    duracionCicloSemana: number;
    duracionHoraClase: number;
    unidadesValorativas: number;
    descripcionAsignatura: string | null;
    estrategiaMetodologica: string | null;
    evaluacion: string | null;
    prerrequisitos: string[];
    objetivos: { tipo: 'general' | 'especifico'; descripcionObjetivo: string }[];
    unidades: {
      nombre: string;
      objetivo: string | null;
      contenidos: { nombre: string; descripcion: string | null }[];
    }[];
    referencias: string[];
    fuentesElectronicas: string[];
  }[];
  absorbidas: {
    idAsignaturaAbsorbe: number;
    /** No absorbe a otra: es la misma asignatura en ambos planes. */
    esLaMisma: boolean;
    codigoAsignatura: string;
    nombreAsignatura: string;
    unidadesValorativas: number;
    prerrequisitos: string[];
    numeroCiclo: number | null;
    correlativo: number | null;
    cicloInicio: string | null;
    cicloFin: string | null;
  }[];
}

export interface ReferenciaPlanApi {
  fragmento: string;
  cita: string;
}

export class ErrorPlanes extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...authHeaders(),
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!response.ok) {
    let message = `Error HTTP ${response.status}`;
    const body = await response.text();
    try {
      const problem = JSON.parse(body) as { title?: string; detail?: string };
      message = problem.detail || problem.title || message;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      message = `Error HTTP ${response.status}: ${response.statusText}`;
    }
    throw new ErrorPlanes(message, response.status);
  }
  if (response.status === 204 || response.status === 202) return undefined as T;
  return response.json() as Promise<T>;
}

export const planesApi = {
  listar: (incluirDesactivados = false) =>
    request<PlanEstudioApi[]>(`/api/planes-estudio?incluirDesactivados=${incluirDesactivados}`),
  obtener: (id: number) => request<PlanEstudioApi>(`/api/planes-estudio/${id}`),
  obtenerDetalles: (id: number) => request<PlanDetalleApi>(`/api/planes-estudio/${id}/detalles`),
  obtenerReporte: (id: number) => request<ReportePlanApi>(`/api/planes-estudio/${id}/reporte`),
  crear: (datos: {
    idCarrera: number;
    modalidad: 'presencial' | 'nopresencial' | 'semipresencial';
    cicloInicio: string;
    cicloFin: string;
    fechaAprobacion?: string | null;
    estadoPlan?: 'borrador';
    tituloOtorgar?: string;
  }) => request<PlanEstudioApi>('/api/planes-estudio', { method: 'POST', body: JSON.stringify(datos) }),
  actualizar: (id: number, datos: Record<string, unknown>) =>
    request<PlanEstudioApi>(`/api/planes-estudio/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),
  cambiarEstado: (id: number, estado: 'borrador' | 'en_revision' | 'aprobado') =>
    request<void>(`/api/planes-estudio/${id}/estado`, { method: 'PUT', body: JSON.stringify({ estado }) }),
  solicitarCodigoDesactivacion: (id: number) =>
    request<void>(`/api/planes-estudio/${id}/codigo-desactivacion`, { method: 'POST' }),
  desactivar: (id: number, codigo: string) =>
    request<void>(`/api/planes-estudio/${id}`, { method: 'DELETE', body: JSON.stringify({ codigo }) }),
  activar: (id: number) => request<void>(`/api/planes-estudio/${id}/activar`, { method: 'PUT' }),
  obtenerBloqueos: (id: number) => request<Record<string, string>>(`/api/planes-estudio/${id}/bloqueos`),
  adquirirBloqueo: (id: number, vista: string) =>
    request<{ usuarioId: string; nombreUsuario: string }>(`/api/planes-estudio/${id}/bloqueos/${vista}`, { method: 'POST' }),
  renovarBloqueo: (id: number, vista: string) =>
    request<void>(`/api/planes-estudio/${id}/bloqueos/${vista}/renovar`, { method: 'PUT' }),
  liberarBloqueo: (id: number, vista: string) =>
    request<void>(`/api/planes-estudio/${id}/bloqueos/${vista}`, { method: 'DELETE', keepalive: true }),
  actualizarSeccion: (id: number, vista: string, datos: Record<string, unknown>) =>
    request<void>(`/api/planes-estudio/${id}/secciones/${vista}`, {
      method: 'PUT',
      body: JSON.stringify(datos),
    }),
  obtenerReferencias: (id: number, vista: string) =>
    request<(ReferenciaPlanApi & { encontrado: boolean })[]>(`/api/planes-estudio/${id}/referencias/${vista}`),
  actualizarReferencias: (id: number, vista: string, referencias: ReferenciaPlanApi[]) =>
    request<void>(`/api/planes-estudio/${id}/referencias/${vista}`, {
      method: 'PUT',
      body: JSON.stringify(referencias),
    }),
};
