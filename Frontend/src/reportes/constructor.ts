import {
  LINEA, leerTexto, marcaNota,
  type Bloque, type BloqueTabla, type BloqueTexto, type EntradaIndice, type Parrafo,
} from './bloques';

export interface ReferenciaSeccion {
  seccion: string | null;
  referencia: string;
  fragmentoTextoAsociado: string | null;
}

type OpcionesTexto = Partial<Omit<BloqueTexto, 'tipo' | 'parrafo'>>;

/** Reúne el contenido de un reporte en orden y coloca cada cita junto a su texto. */
export class Constructor {
  readonly bloques: Bloque[] = [];
  readonly notas: string[] = [];
  readonly indice: EntradaIndice[] = [];
  private pendientes: ReferenciaSeccion[] = [];
  private ultimo: Parrafo | null = null;
  /** Espacio que el último título deja antes del contenido. */
  private siguiente = 0;
  private readonly referencias: ReferenciaSeccion[];

  constructor(referencias: ReferenciaSeccion[] = []) {
    this.referencias = referencias.filter((item) => item.referencia.trim());
  }

  /** Desde aquí se buscan los fragmentos de las citas de esta sección del plan. */
  abrirSeccion(seccion: string) {
    this.pendientes = this.referencias.filter((item) => item.seccion === seccion);
  }

  /** Una cita cuyo texto ya no aparece se conserva al final de su sección. */
  cerrarSeccion() {
    if (this.ultimo) {
      for (const pendiente of this.pendientes) this.ultimo.texto += this.anotar(pendiente.referencia);
    }
    this.pendientes = [];
  }

  private anotar(referencia: string): string {
    this.notas.push(referencia.replace(/\s+/g, ' ').trim());
    return marcaNota(this.notas.length - 1);
  }

  /** Inserta la marca de cada cita pendiente justo después de su fragmento. */
  citar(texto: string | null | undefined): string {
    let resultado = (texto ?? '').normalize();
    this.pendientes = this.pendientes.filter((pendiente) => {
      const palabras = (pendiente.fragmentoTextoAsociado ?? '').normalize().trim().split(/\s+/).filter(Boolean);
      if (palabras.length === 0) return true;
      // Entre palabras puede haber saltos de línea o la marca de otra cita.
      const patron = palabras
        .map((palabra) => [...palabra]
          .map((letra) => letra.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
          .join('[\\ue000-\\uf8ff]*'))
        .join('[\\s\\ue000-\\uf8ff]+');
      const hallado = new RegExp(patron, 'u').exec(resultado);
      if (!hallado) return true;
      let fin = hallado.index + hallado[0].length;
      while (/[\ue000-\uf8ff]/.test(resultado[fin] ?? '')) fin += 1;
      resultado = resultado.slice(0, fin) + this.anotar(pendiente.referencia) + resultado.slice(fin);
      return false;
    });
    return resultado;
  }

  salto(horizontal = false) {
    this.bloques.push({ tipo: 'salto', horizontal });
  }

  parrafo(parrafo: Parrafo, opciones: OpcionesTexto = {}) {
    this.ultimo = parrafo;
    this.bloques.push({
      tipo: 'texto', parrafo, arriba: 0, junto: false, ...opciones,
      antes: (opciones.antes ?? 0) + this.tomarEspacio(),
    });
  }

  /** Texto libre del usuario: respeta sus párrafos, listas y renglones en blanco. */
  texto(valor: string | null | undefined, opciones: { antes?: number; sangria?: number; aparte?: boolean } = {}) {
    leerTexto(this.citar(valor)).forEach(({ parrafo, antes }, indice) => {
      if (opciones.sangria && !parrafo.marca) parrafo.sangria = opciones.sangria;
      const separacion = opciones.aparte && indice > 0 ? LINEA : antes;
      this.parrafo(parrafo, { antes: indice === 0 ? opciones.antes ?? 0 : separacion });
    });
  }

  /** Elementos con título en negrita y su descripción debajo. */
  elementos(
    elementos: { nombre: string | null; descripcion: string | null }[],
    opciones: { separarPrimero?: boolean; alTerminar?: (indice: number) => void } = {},
  ) {
    elementos.forEach((elemento, indice) => {
      const antes = indice > 0 || opciones.separarPrimero ? LINEA : 0;
      if (elemento.nombre?.trim()) {
        this.parrafo(
          { texto: this.citar(elemento.nombre.trim()), negrita: true, alineacion: 'left' },
          { antes, junto: Boolean(elemento.descripcion?.trim()) },
        );
        this.texto(elemento.descripcion);
      } else {
        this.texto(elemento.descripcion, { antes });
      }
      opciones.alTerminar?.(indice);
    });
  }

  /** Título principal, centrado y con entrada en el índice. */
  titulo(numero: string, texto: string, opciones: {
    antes?: number; arriba?: number; despues?: number; separacion?: number; sangriaIndice?: number;
    /** Sangría del título; con `primerRenglon` negativo solo afecta a los renglones siguientes. */
    sangria?: number; primerRenglon?: number;
  } = {}) {
    const ancla = `seccion-${this.indice.length + 1}`;
    this.indice.push({ numero, texto, sangria: 0, sangriaTexto: opciones.sangriaIndice ?? 24, ancla });
    this.parrafo(
      {
        texto, negrita: true, alineacion: 'center', ajustarLetras: true,
        sangria: opciones.sangria, primerRenglon: opciones.primerRenglon,
        ...(numero ? { marca: numero, sangriaMarca: -(opciones.separacion ?? 18) } : {}),
      },
      { antes: opciones.antes ?? 0, arriba: opciones.arriba ?? 0, junto: true, ancla },
    );
    this.siguiente = opciones.despues ?? 16;
  }

  /** Subtítulo numerado ("7.1-"), a la izquierda. */
  subtitulo(numero: string, texto: string, opciones: {
    antes?: number; arriba?: number; despues?: number; sangria?: number; sangriaIndice?: number;
    /** El texto sigue al número sin alinearse con la sangría de los demás renglones. */
    enRenglon?: boolean;
  } = {}) {
    const ancla = `seccion-${this.indice.length + 1}`;
    const sangria = opciones.sangria ?? 0;
    this.indice.push({ numero, texto, sangria: 12, sangriaTexto: opciones.sangriaIndice ?? 0, ancla });
    this.parrafo(
      sangria > 0 && !opciones.enRenglon
        ? { texto, negrita: true, ajustarLetras: true, marca: numero, sangriaMarca: 0, sangria }
        : { texto: `${numero} ${texto}`, negrita: true, ajustarLetras: true, sangria, primerRenglon: -sangria, ...(sangria ? {} : { alineacion: 'left' as const }) },
      { antes: opciones.antes ?? 0, arriba: opciones.arriba ?? 0, junto: true, ancla },
    );
    this.siguiente = opciones.despues ?? 0;
  }

  /** Espacio pendiente después de un título; se usa una sola vez. */
  tomarEspacio(): number {
    const espacio = this.siguiente;
    this.siguiente = 0;
    return espacio;
  }

  imagen(imagen: HTMLImageElement, altoMaximo: number, antes = 6) {
    this.bloques.push({ tipo: 'imagen', imagen, altoMaximo, antes: antes + this.tomarEspacio() });
  }

  tabla(tabla: Pick<BloqueTabla, 'bordes' | 'filas'> & Partial<Omit<BloqueTabla, 'tipo'>>) {
    this.bloques.push({
      tipo: 'tabla', cabecera: { altos: [], celdas: [] }, grupos: [],
      relleno: 5.2, partirFilas: false, bordeDoble: false, ...tabla,
      antes: (tabla.antes ?? 0) + this.tomarEspacio(),
    });
  }
}

/** Las imágenes deben estar cargadas para conocer su proporción. */
export async function cargarImagen(origen: string): Promise<HTMLImageElement | null> {
  const imagen = new Image();
  imagen.src = origen;
  await esperarImagen(imagen);
  return imagen.naturalWidth > 0 ? imagen : null;
}

/** No se usa `decode()`: queda en pausa si la persona cambia de pestaña mientras se prepara el reporte. */
export function esperarImagen(imagen: HTMLImageElement): Promise<void> {
  if (imagen.complete) return Promise.resolve();
  return new Promise((resolver) => {
    imagen.addEventListener('load', () => resolver(), { once: true });
    imagen.addEventListener('error', () => resolver(), { once: true });
  });
}
