// La duración se guarda en horas decimales (1.5) y se muestra como horas y minutos (1:30).
export function leerDuracion(texto: string): number | null {
  const valor = texto.trim();
  const horaMinutos = /^(\d{1,3}):([0-5]\d)$/.exec(valor);
  if (horaMinutos) {
    return Math.round((Number(horaMinutos[1]) + Number(horaMinutos[2]) / 60) * 100) / 100;
  }
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(valor)) return null;
  return Number(valor.replace(',', '.'));
}

export function formatearDuracion(horas: number): string {
  const minutos = Math.round(horas * 60);
  return `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, '0')}`;
}

export const MENSAJE_DURACION_INVALIDA =
  'Escribe la duración de la hora clase en horas y minutos (1:30) o con decimales (1.5).';
