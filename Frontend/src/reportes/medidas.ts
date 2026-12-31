// Medidas de la hoja en el documento aprobado, en puntos. Las comparten el PDF y el Word.

export const VERTICAL = { ancho: 612, alto: 792, izquierda: 85.05, derecha: 541.1, arriba: 70.9, abajo: 721.1, logo: 61, clase: 'vertical' };
export const HORIZONTAL = { ancho: 792, alto: 612, izquierda: 70.9, derecha: 721.1, arriba: 85.1, abajo: 541.1, logo: 46.8, clase: 'horizontal' };
export type Formato = typeof VERTICAL;

export const LOGO_ENCABEZADO = { y: 23, ancho: 137.5, alto: 34.2 };
/** Texto junto al logo: distancia horizontal desde el logo y línea base del primer renglón. */
export const TEXTO_ENCABEZADO = { x: 140.1, base: 24.6, linea: 9.2 };
/** Línea base del número de página y de la fecha de impresión, desde el borde inferior. */
export const PIE_BASE = 38.4;
export const LOGO_PORTADA = { x: 85.1, y: 70.9, ancho: 454.9, alto: 86.8, texto: 176.2, linea: 26.55 };

export const formatearFechaHora = (fecha: Date) => {
  const dos = (numero: number) => String(numero).padStart(2, '0');
  return `${dos(fecha.getDate())}/${dos(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`;
};
