import { API_BASE_URL, authHeaders } from '../config/api';

export const TIPOS_CAMBIO = ['Inserción', 'Edición', 'Eliminación', 'Desactivación', 'Reactivación'] as const;

export interface RegistroCambioApi {
  idRegistroCambio: number;
  nombreUsuario: string;
  correoUsuario: string;
  rolUsuario: string | null;
  tipoCambio: string | null;
  tituloCambio: string;
  datoNuevo: string | null;
  datoAnterior: string | null;
  fechaHora: string;
}

export interface FiltrosRegistroCambios {
  usuario: string;
  titulo: string;
  tipo: string;
  /** Días en formato AAAA-MM-DD, en la hora local de quien consulta. */
  desde: string;
  hasta: string;
}

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers: authHeaders(),
  });
  if (!response.ok) {
    let message = `Error HTTP ${response.status}`;
    try {
      const problem = (await response.json()) as { title?: string; detail?: string };
      message = problem.detail || problem.title || message;
    } catch {
      // Some responses have no JSON body.
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

const inicioDelDia = (dia: string, diasExtra = 0) => {
  const [anio, mes, numero] = dia.split('-').map(Number);
  return new Date(anio, mes - 1, numero + diasExtra).toISOString();
};

export const registroCambiosApi = {
  listar: (filtros: FiltrosRegistroCambios, pagina: number, tamano: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina), tamano: String(tamano) });
    if (filtros.usuario.trim()) parametros.set('usuario', filtros.usuario.trim());
    if (filtros.titulo.trim()) parametros.set('titulo', filtros.titulo.trim());
    if (filtros.tipo) parametros.set('tipo', filtros.tipo);
    if (filtros.desde) parametros.set('desde', inicioDelDia(filtros.desde));
    if (filtros.hasta) parametros.set('hasta', inicioDelDia(filtros.hasta, 1));
    return request<{ total: number; registros: RegistroCambioApi[] }>(`/api/registro-cambios?${parametros}`);
  },
  obtener: (id: number) => request<RegistroCambioApi>(`/api/registro-cambios/${id}`),
};
