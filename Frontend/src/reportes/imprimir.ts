import type { ContenidoReporte, Tipografia } from './bloques';
import { esperarImagen } from './constructor';
import { Maquetador } from './paginas';
import { crearWord } from './word';

export type FormatoReporte = 'word' | 'pdf';

/** Reparte el reporte en hojas dentro de un documento oculto. */
function maquetar(contenido: ContenidoReporte, tipografia: Tipografia, fecha: Date) {
  const marco = document.createElement('iframe');
  marco.title = 'Reporte para imprimir';
  marco.setAttribute('aria-hidden', 'true');
  marco.style.cssText = 'position:fixed;left:-20000px;top:0;width:1200px;height:1100px;border:0';
  document.body.append(marco);
  try {
    const ventana = marco.contentWindow;
    const documento = marco.contentDocument;
    if (!ventana || !documento) throw new Error('El navegador no permitió preparar el reporte.');
    documento.open();
    documento.write('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"></head><body></body></html>');
    documento.close();
    const maquetador = new Maquetador(documento, contenido, tipografia, fecha);
    maquetador.maquetar();
    return { marco, ventana, documento, paginas: maquetador.paginaDe };
  } catch (error) {
    marco.remove();
    throw error;
  }
}

/** Abre la ventana de impresión del navegador, desde donde se guarda como PDF. */
async function imprimirPdf(contenido: ContenidoReporte, tipografia: Tipografia, fecha: Date): Promise<void> {
  const { marco, ventana, documento } = maquetar(contenido, tipografia, fecha);
  await Promise.all([...documento.images].map(esperarImagen));

  // El navegador propone el título de la página como nombre del archivo PDF.
  const tituloAnterior = document.title;
  document.title = contenido.titulo;
  ventana.addEventListener('afterprint', () => {
    document.title = tituloAnterior;
    // Algunos navegadores siguen leyendo el documento un momento después de cerrar la ventana.
    setTimeout(() => marco.remove(), 1000);
  }, { once: true });
  ventana.focus();
  ventana.print();
}

async function descargarWord(contenido: ContenidoReporte, tipografia: Tipografia, fecha: Date): Promise<void> {
  // Word no calcula el índice al abrir: los números de página se dejan escritos.
  let paginas: ReadonlyMap<string, number> = new Map();
  if (contenido.indice.length > 0) {
    const reparto = maquetar(contenido, tipografia, fecha);
    paginas = reparto.paginas;
    reparto.marco.remove();
  }
  const direccion = URL.createObjectURL(await crearWord(contenido, tipografia, fecha, paginas));
  const enlace = document.createElement('a');
  enlace.href = direccion;
  enlace.download = `${contenido.titulo.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()}.docx`;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(direccion), 60_000);
}

export const generarReporte = (
  contenido: ContenidoReporte, tipografia: Tipografia, formato: FormatoReporte, fecha = new Date(),
): Promise<void> => (formato === 'word' ? descargarWord : imprimirPdf)(contenido, tipografia, fecha);
