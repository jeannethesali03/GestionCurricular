import { API_BASE_URL, authHeaders } from '../config/api';

export type TipoAsignacion = 'planes' | 'asignaturas';

export interface AsignacionApi {
  idAsignacion: number;
  tipo: TipoAsignacion;
  idElemento: number;
  codigoElemento: string;
  nombreElemento: string;
  idFacultad: number | null;
  nombreFacultad: string;
  nombreSede: string;
  idUsuario: number;
  nombreUsuario: string;
  correo: string;
  rol: string;
  estado: 'activa' | 'inactiva';
}

export interface ElementoOpcionApi {
  idElemento: number;
  codigo: string;
  nombre: string;
  idFacultad: number;
}

export interface UsuarioOpcionApi {
  idUsuario: number;
  nombreCompleto: string;
  correo: string;
  rol: string;
  idFacultad: number;
}

export interface AsignacionesOpcionesApi {
  facultades: { idFacultad: number; nombreFacultad: string; nombreSede: string }[];
  usuarios: UsuarioOpcionApi[];
  planes: ElementoOpcionApi[];
  asignaturas: ElementoOpcionApi[];
}

export class ErrorAsignaciones extends Error {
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
    try {
      const problem = (await response.json()) as { title?: string; detail?: string };
      message = problem.detail || problem.title || message;
    } catch {
      // Some responses have no JSON body.
    }
    throw new ErrorAsignaciones(message, response.status);
  }

  if (response.status === 204 || response.status === 202) return undefined as T;
  return response.json() as Promise<T>;
}

export const asignacionesApi = {
  listar: () => request<AsignacionApi[]>('/api/asignaciones'),
  obtenerOpciones: () => request<AsignacionesOpcionesApi>('/api/asignaciones/opciones'),
  crear: (datos: { idsUsuarios: number[]; idsPlanes: number[]; idsAsignaturas: number[] }) =>
    request<{ creadas: number; reactivadas: number; existentes: number }>('/api/asignaciones', {
      method: 'POST',
      body: JSON.stringify(datos),
    }),
  solicitarCodigoDesactivacion: (tipo: TipoAsignacion, id: number) =>
    request<void>(`/api/asignaciones/${tipo}/${id}/codigo-desactivacion`, { method: 'POST' }),
  desactivar: (tipo: TipoAsignacion, id: number, codigo: string) =>
    request<void>(`/api/asignaciones/${tipo}/${id}`, {
      method: 'DELETE',
      body: JSON.stringify({ codigo }),
    }),
  activar: (tipo: TipoAsignacion, id: number) =>
    request<void>(`/api/asignaciones/${tipo}/${id}/activar`, { method: 'PUT' }),
};
