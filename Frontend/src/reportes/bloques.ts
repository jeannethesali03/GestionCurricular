// Piezas con las que se arma un reporte. Todas las medidas están en puntos y salen
// del documento aprobado: 612 × 792 pt (carta), letra de 12 pt e interlineado de 1.5.

export type Tipografia = 'Arial' | 'Times New Roman';
export type Alineacion = 'justify' | 'left' | 'center';

/** Interlineado de 1.5, 1.15 y sencillo con letra de 12 pt. */
export const LINEA = 20.7;
export const LINEA_COMPACTA = 15.95;
export const LINEA_SENCILLA = 13.8;

export interface EstiloParrafo {
  linea?: number;
  letra?: number;
  negrita?: boolean;
  cursiva?: boolean;
  subrayado?: boolean;
  alineacion?: Alineacion;
  /** Distancia del texto al margen izquierdo. */
  sangria?: number;
  /** Desplazamiento adicional del primer renglón. */
  primerRenglon?: number;
  /** Los títulos del formato ajustan el espacio entre pares de letras ("AV", "PA"). */
  ajustarLetras?: boolean;
  /** Una palabra apenas más ancha que su celda no se parte. */
  sinCorte?: boolean;
  /** Marca que va antes del texto ("1.", "a)", "-") y su distancia al margen. */
  marca?: string;
  sangriaMarca?: number;
}

/** Texto con las marcas de nota al pie intercaladas (ver NOTA_INICIAL). */
export interface Parrafo extends EstiloParrafo {
  texto: string;
}

export interface BloqueTexto {
  tipo: 'texto';
  parrafo: Parrafo;
  /** Espacio previo; no se aplica al comienzo de una página. */
  antes: number;
  /** Espacio previo que se conserva también al comienzo de una página. */
  arriba: number;
  /** No puede quedar separado del bloque siguiente. */
  junto: boolean;
  ancla?: string;
}

/** Fila de columnas independientes, como las de "Generalidades". */
export interface BloqueDatos {
  tipo: 'datos';
  columnas: { x: number; ancho: number; parrafos: Parrafo[] }[];
  antes: number;
}

export interface BloqueImagen {
  tipo: 'imagen';
  imagen: HTMLImageElement;
  antes: number;
  altoMaximo: number;
}

export interface BloqueSalto {
  tipo: 'salto';
  horizontal: boolean;
}

export interface Celda {
  /** Columnas que ocupa: [primera, última]. */
  columnas: [number, number];
  parrafos: Parrafo[];
  fondo?: string;
  alCentro?: boolean;
}

export interface Fila {
  celdas: Celda[];
  altoMinimo?: number;
}

/** Celda que abarca varias filas; se corta y continúa si la tabla cambia de página. */
export interface Grupo extends Celda {
  desde: number;
  hasta: number;
}

export interface CeldaCabecera extends Celda {
  filas: [number, number];
}

export interface BloqueTabla {
  tipo: 'tabla';
  /** Posición horizontal de cada línea vertical, desde el borde de la hoja. */
  bordes: number[];
  cabecera: { altos: number[]; celdas: CeldaCabecera[] };
  filas: Fila[];
  grupos: Grupo[];
  antes: number;
  relleno: number;
  /** Las filas pueden continuar en la página siguiente. */
  partirFilas: boolean;
  bordeDoble: boolean;
}

export type Bloque = BloqueTexto | BloqueDatos | BloqueImagen | BloqueSalto | BloqueTabla;

export interface EntradaIndice {
  /** Numeración ("7.", "7.1-"); el texto empieza en `sangriaTexto`. */
  numero: string;
  texto: string;
  sangria: number;
  sangriaTexto: number;
  ancla: string;
}

export interface Portada {
  /** Un renglón vacío deja un espacio en blanco. */
  renglones: string[];
}

export interface ContenidoReporte {
  titulo: string;
  portada?: Portada;
  /** Renglones que acompañan al logo en cada página. */
  encabezado: string[];
  indice: EntradaIndice[];
  bloques: Bloque[];
  /** Citas al pie. Su posición en la lista es la que usa `marcaNota`. */
  notas: string[];
}

// Cada nota se marca dentro del texto con un carácter de uso privado de Unicode.
const NOTA_INICIAL = 0xe000;
export const MARCAS_NOTA = /[\ue000-\uf8ff]/g;
export const marcaNota = (indice: number) => String.fromCharCode(NOTA_INICIAL + indice);
export const indiceNota = (marca: string) => marca.charCodeAt(0) - NOTA_INICIAL;

/** Parte un texto escrito por el usuario en párrafos, listas y espacios en blanco. */
export function leerTexto(texto: string): { parrafo: Parrafo; antes: number }[] {
  const resultado: { parrafo: Parrafo; antes: number }[] = [];
  let antes = 0;
  for (const renglon of texto.replace(/\r\n?/g, '\n').split('\n')) {
    const limpio = renglon.trim();
    if (!limpio) {
      if (resultado.length > 0) antes = LINEA;
      continue;
    }
    const item = /^([-–•*]|\d{1,2}[.)]|[a-zñ][.)])\s+(.+)$/.exec(limpio);
    resultado.push({
      antes,
      parrafo: item
        ? { texto: item[2], marca: /^[•*–]$/.test(item[1]) ? '-' : item[1], sangriaMarca: 18, sangria: 36 }
        : { texto: limpio },
    });
    antes = 0;
  }
  return resultado;
}

const ROMANOS: [number, string][] = [
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

export function romano(numero: number): string {
  let resto = numero;
  let texto = '';
  for (const [valor, letra] of ROMANOS) {
    while (resto >= valor) {
      texto += letra;
      resto -= valor;
    }
  }
  return texto;
}

/** "1-2027" → "01 – 2027". */
export function formatearCiclo(ciclo: string, separador = ' – '): string {
  const partes = /^\s*0?(\d+)\s*[-–/]\s*(\d{4})\s*$/.exec(ciclo);
  return partes ? `${partes[1].padStart(2, '0')}${separador}${partes[2]}` : ciclo;
}

export const nombrarFacultad = (nombre: string) =>
  (/^facultad\b/i.test(nombre.trim()) ? nombre.trim() : `Facultad de ${nombre.trim()}`);

export const MODALIDADES: Record<string, string> = {
  presencial: 'Presencial',
  semipresencial: 'Semipresencial',
  nopresencial: 'No presencial',
};

export const UNIVERSIDAD = 'Universidad Católica de El Salvador';

export const encabezadoDe = (datos: {
  facultad?: string | null; carrera?: string | null; modalidad: string; cicloInicio?: string; cicloFin?: string;
}): string[] => [
  UNIVERSIDAD,
  datos.facultad?.trim() ? nombrarFacultad(datos.facultad) : '',
  datos.carrera ?? '',
  `Modalidad ${MODALIDADES[datos.modalidad] ?? datos.modalidad}`,
  datos.cicloInicio && datos.cicloFin
    ? `Vigencia del ciclo ${formatearCiclo(datos.cicloInicio)} al ${formatearCiclo(datos.cicloFin, ' - ')}`
    : '',
].filter(Boolean);
