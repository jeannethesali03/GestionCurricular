import {
  LINEA, LINEA_SENCILLA, MARCAS_NOTA, indiceNota,
  type BloqueTabla, type Celda, type ContenidoReporte, type Grupo, type Parrafo, type Tipografia,
} from './bloques';
import {
  HORIZONTAL, LOGO_ENCABEZADO, LOGO_PORTADA, PIE_BASE, TEXTO_ENCABEZADO, VERTICAL, formatearFechaHora,
  type Formato,
} from './medidas';
import logoEncabezado from '../assets/reportes/encabezado.png';
import logoPortada from '../assets/reportes/portada.png';

const PX = 96 / 72;
const TRAZO = 0.48;
const LETRA = 12;
const LETRA_NOTA = 10;
const LINEA_NOTA = 11.5;
/** El renglón vacío que lleva la raya de las notas. */
const SEPARADOR_NOTAS = LINEA_SENCILLA;

export const FUENTES: Record<Tipografia, string> = {
  Arial: 'Arial, Helvetica, sans-serif',
  'Times New Roman': '"Times New Roman", Times, serif',
};

const estilos = (tipografia: Tipografia) => `
@page { margin: 0; }
@page vertical { size: ${VERTICAL.ancho}pt ${VERTICAL.alto}pt; margin: 0; }
@page horizontal { size: ${HORIZONTAL.ancho}pt ${HORIZONTAL.alto}pt; margin: 0; }
html, body { margin: 0; padding: 0; background: white; }
body {
  color: black; font-family: ${FUENTES[tipografia]}; font-size: ${LETRA}pt; line-height: ${LINEA}pt;
  font-kerning: none; font-variant-ligatures: none; text-rendering: geometricPrecision; hyphens: none;
  print-color-adjust: exact; -webkit-print-color-adjust: exact;
}
.hoja { position: relative; overflow: hidden; break-after: page; break-inside: avoid; }
.hoja:last-child { break-after: auto; }
.vertical { page: vertical; width: ${VERTICAL.ancho}pt; height: ${VERTICAL.alto}pt; }
.horizontal { page: horizontal; width: ${HORIZONTAL.ancho}pt; height: ${HORIZONTAL.alto}pt; }
.hoja > * { position: absolute; }
.p { box-sizing: border-box; overflow-wrap: anywhere; }
.medidor { position: absolute; top: 0; left: 0; visibility: hidden; }
.medidor .p { position: relative; }
.marca { position: absolute; top: 0; }
.marca-en-linea { display: inline-block; text-indent: 0; text-align: left; white-space: nowrap; text-align-last: left; }
.suelto { white-space: pre; }
a { color: inherit; text-decoration: none; }
sup { font-size: 8pt; line-height: 0; vertical-align: baseline; position: relative; top: -4pt; font-weight: normal; font-style: normal; }
.nota sup { font-size: 6.6pt; top: -3.3pt; }
svg { left: 0; top: 0; }
`;

interface Medido {
  elemento: HTMLElement;
  lineas: number;
  linea: number;
  letra: number;
  /** Notas citadas en cada renglón. */
  notas: number[][];
}

/** Renglones [desde, hasta) de un párrafo. */
interface Tramo {
  medido: Medido;
  desde: number;
  hasta: number;
}

interface CeldaAbierta {
  celda: Celda;
  tramos: Tramo[];
}

const altoTramos = (tramos: Tramo[]) =>
  tramos.reduce((total, tramo) => total + (tramo.hasta - tramo.desde) * tramo.medido.linea, 0);

const notasDe = (tramos: Tramo[]) =>
  tramos.flatMap(({ medido, desde, hasta }) => medido.notas.slice(desde, hasta).flat());

const completo = (medido: Medido): Tramo => ({ medido, desde: 0, hasta: medido.lineas });

/** Word pone el espacio del interlineado debajo del texto; el navegador lo reparte. */
function ajusteVertical(letra: number, linea: number): number {
  const ascenso = Math.round(letra * PX * 0.905);
  const descenso = Math.round(letra * PX * 0.212);
  const enNavegador = (linea * PX - ascenso - descenso) / 2 + ascenso;
  return letra * 0.938 - enNavegador / PX;
}

/** Distribuye el contenido en hojas carta dentro de `documento`. */
export class Maquetador {
  private readonly documento: Document;
  private readonly contenido: ContenidoReporte;
  private readonly tipografia: Tipografia;
  private readonly impreso: string;
  private readonly medidor: HTMLElement;
  private readonly medidos = new Map<Parrafo, Medido>();
  private readonly numeros = new Map<number, number>();
  private readonly notas = new Map<number, Medido>();
  /** Página en la que quedó cada entrada del índice. */
  readonly paginaDe = new Map<string, number>();
  private readonly hojas: HTMLElement[] = [];

  private formato: Formato = VERTICAL;
  private hoja: HTMLElement | null = null;
  private y = 0;
  private notasHoja: number[] = [];
  private figuras: string[] = [];
  /** Líneas de las tablas de la hoja: posición fija y tramos que cubre cada una. */
  private lineas = new Map<string, [number, number][]>();
  private primeraPagina = 1;

  constructor(documento: Document, contenido: ContenidoReporte, tipografia: Tipografia, fecha: Date) {
    this.documento = documento;
    this.contenido = contenido;
    this.tipografia = tipografia;
    this.impreso = `Impreso: ${formatearFechaHora(fecha)}`;
    this.medidor = documento.createElement('div');
    this.medidor.className = 'medidor';
  }

  maquetar(): number {
    const { documento, contenido } = this;
    documento.title = contenido.titulo;
    const estilo = documento.createElement('style');
    estilo.textContent = estilos(this.tipografia);
    documento.head.append(estilo);
    documento.body.append(this.medidor);

    this.prepararMedidas();
    const paginasIndice = this.repartirIndice();
    this.primeraPagina = 1 + (contenido.portada ? 1 : 0) + paginasIndice.length;
    this.distribuir();

    const inicio = [
      ...(contenido.portada ? [this.crearPortada()] : []),
      ...this.crearIndice(paginasIndice),
    ];
    this.medidor.remove();
    documento.body.append(...inicio, ...this.hojas);
    return inicio.length + this.hojas.length;
  }

  // ---------------------------------------------------------------- Medidas

  /** Se insertan todos los textos juntos: medir de uno en uno obligaría a recalcular cada vez. */
  private prepararMedidas() {
    const preparar = (parrafo: Parrafo, ancho: number) => {
      for (const marca of parrafo.texto.match(MARCAS_NOTA) ?? []) {
        this.numeros.set(indiceNota(marca), this.numeros.size + 1);
      }
      const elemento = this.crearParrafo(parrafo);
      elemento.style.width = `${ancho}pt`;
      this.medidor.append(elemento);
      this.medidos.set(parrafo, {
        elemento, lineas: 0, linea: parrafo.linea ?? LINEA, letra: parrafo.letra ?? LETRA, notas: [],
      });
    };

    let formato: Formato = VERTICAL;
    for (const bloque of this.contenido.bloques) {
      const anchoTexto = formato.derecha - formato.izquierda;
      if (bloque.tipo === 'salto') formato = bloque.horizontal ? HORIZONTAL : VERTICAL;
      if (bloque.tipo === 'texto') preparar(bloque.parrafo, anchoTexto);
      if (bloque.tipo === 'datos') {
        for (const columna of bloque.columnas) columna.parrafos.forEach((parrafo) => preparar(parrafo, columna.ancho));
      }
      if (bloque.tipo === 'tabla') {
        const prepararCelda = (celda: Celda) => celda.parrafos.forEach((parrafo) => preparar(
          parrafo,
          bloque.bordes[celda.columnas[1] + 1] - bloque.bordes[celda.columnas[0]] - 2 * bloque.relleno,
        ));
        bloque.cabecera.celdas.forEach(prepararCelda);
        bloque.filas.forEach((fila, indice) => {
          bloque.grupos.filter((grupo) => grupo.desde === indice).forEach(prepararCelda);
          fila.celdas.forEach(prepararCelda);
        });
      }
    }

    this.contenido.notas.forEach((nota, indice) => {
      const elemento = this.documento.createElement('div');
      elemento.className = 'p nota';
      elemento.style.cssText = `width:${VERTICAL.derecha - VERTICAL.izquierda}pt;font-size:${LETRA_NOTA}pt;line-height:${LINEA_NOTA}pt;text-align:justify`;
      const numero = this.documento.createElement('sup');
      numero.textContent = String(this.numeros.get(indice) ?? '');
      elemento.append(numero, ' ', ...this.crearTexto(nota));
      this.medidor.append(elemento);
      this.notas.set(indice, { elemento, lineas: 0, linea: LINEA_NOTA, letra: LETRA_NOTA, notas: [] });
    });

    for (const medido of [...this.medidos.values(), ...this.notas.values()]) this.medir(medido);
  }

  private medir(medido: Medido) {
    const caja = medido.elemento.getBoundingClientRect();
    medido.lineas = Math.max(1, Math.round(caja.height / PX / medido.linea));
    medido.notas = Array.from({ length: medido.lineas }, () => []);
    medido.elemento.querySelectorAll<HTMLElement>('sup[data-nota]').forEach((marca) => {
      const linea = this.lineaDe(medido, marca.getBoundingClientRect());
      medido.notas[linea].push(Number(marca.dataset.nota));
    });
  }

  private lineaDe(medido: Medido, rect: DOMRect): number {
    const distancia = (rect.top + rect.height / 2 - medido.elemento.getBoundingClientRect().top) / PX;
    return Math.min(medido.lineas - 1, Math.max(0, Math.floor(distancia / medido.linea)));
  }

  /** Punto del texto donde comienza un renglón. */
  private inicioDeLinea(medido: Medido, linea: number): [Node, number] {
    const recorrido = this.documento.createTreeWalker(medido.elemento, NodeFilter.SHOW_TEXT, (nodo) =>
      (nodo.parentElement?.closest('.marca') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    const textos: Text[] = [];
    while (recorrido.nextNode()) textos.push(recorrido.currentNode as Text);
    const total = textos.reduce((suma, texto) => suma + texto.length, 0);
    const ubicar = (posicion: number): [Text, number] => {
      let resto = posicion;
      for (const texto of textos) {
        if (resto < texto.length) return [texto, resto];
        resto -= texto.length;
      }
      return [textos[textos.length - 1], textos[textos.length - 1].length];
    };
    const rango = this.documento.createRange();
    const lineaEn = (posicion: number) => {
      const [nodo, desplazamiento] = ubicar(posicion);
      rango.setStart(nodo, desplazamiento);
      rango.setEnd(nodo, Math.min(nodo.length, desplazamiento + 1));
      const rects = rango.getClientRects();
      return rects.length > 0 ? this.lineaDe(medido, rects[rects.length - 1]) : null;
    };
    let menor = 0;
    let mayor = total;
    while (menor < mayor) {
      const medio = (menor + mayor) >> 1;
      // Un espacio al final del renglón puede no tener posición: se decide con el carácter siguiente.
      let consulta = medio;
      let encontrada = lineaEn(consulta);
      while (encontrada === null && consulta + 1 < mayor) {
        consulta += 1;
        encontrada = lineaEn(consulta);
      }
      if (encontrada !== null && encontrada < linea) menor = consulta + 1;
      else mayor = medio;
    }
    return ubicar(menor);
  }

  // ---------------------------------------------------------------- Textos

  private crearTexto(texto: string): Node[] {
    const nodos: Node[] = [];
    const patron = /([\ue000-\uf8ff])|(https?:\/\/[^\s\ue000-\uf8ff]*[^\s\ue000-\uf8ff.,;:)\]])/g;
    let ultimo = 0;
    for (const hallado of texto.matchAll(patron)) {
      if (hallado.index > ultimo) nodos.push(this.documento.createTextNode(texto.slice(ultimo, hallado.index)));
      if (hallado[1]) {
        const marca = this.documento.createElement('sup');
        marca.dataset.nota = String(indiceNota(hallado[1]));
        marca.textContent = String(this.numeros.get(indiceNota(hallado[1])) ?? '');
        nodos.push(marca);
      } else {
        const enlace = this.documento.createElement('a');
        enlace.href = hallado[2];
        enlace.textContent = hallado[2];
        nodos.push(enlace);
      }
      ultimo = hallado.index + hallado[0].length;
    }
    if (ultimo < texto.length) nodos.push(this.documento.createTextNode(texto.slice(ultimo)));
    return nodos;
  }

  private crearParrafo(parrafo: Parrafo): HTMLElement {
    const elemento = this.documento.createElement('div');
    elemento.className = 'p';
    const { style } = elemento;
    style.fontSize = `${parrafo.letra ?? LETRA}pt`;
    style.lineHeight = `${parrafo.linea ?? LINEA}pt`;
    style.textAlign = parrafo.alineacion ?? 'justify';
    if (parrafo.sangria) style.paddingLeft = `${parrafo.sangria}pt`;
    if (parrafo.primerRenglon) style.textIndent = `${parrafo.primerRenglon}pt`;
    if (parrafo.sinCorte) style.whiteSpace = 'nowrap';
    if (parrafo.ajustarLetras) style.fontKerning = 'normal';
    if (parrafo.negrita) style.fontWeight = 'bold';
    if (parrafo.cursiva) style.fontStyle = 'italic';
    if (parrafo.subrayado) style.textDecoration = 'underline';
    if (parrafo.marca) {
      const marca = this.documento.createElement('span');
      const posicion = parrafo.sangriaMarca ?? 0;
      marca.textContent = parrafo.marca;
      // Una marca negativa va dentro del renglón y ocupa ese ancho.
      marca.className = posicion < 0 ? 'marca-en-linea' : 'marca';
      if (posicion < 0) marca.style.width = `${-posicion}pt`;
      else marca.style.left = `${posicion}pt`;
      elemento.append(marca);
    }
    elemento.append(...this.crearTexto(parrafo.texto));
    return elemento;
  }

  private copiarTramo({ medido, desde, hasta }: Tramo): HTMLElement {
    const { elemento, lineas } = medido;
    if (desde === 0 && hasta === lineas) return elemento.cloneNode(true) as HTMLElement;
    const rango = this.documento.createRange();
    rango.selectNodeContents(elemento);
    if (desde > 0) rango.setStart(...this.inicioDeLinea(medido, desde));
    if (hasta < lineas) rango.setEnd(...this.inicioDeLinea(medido, hasta));
    const copia = elemento.cloneNode(false) as HTMLElement;
    copia.append(rango.cloneContents());
    // El párrafo continúa: su último renglón en esta hoja también va justificado.
    if (hasta < lineas && copia.style.textAlign === 'justify') copia.style.textAlignLast = 'justify';
    return copia;
  }

  private colocar(hoja: HTMLElement, elemento: HTMLElement, x: number, y: number, medido: { letra: number; linea: number }) {
    elemento.style.left = `${x}pt`;
    elemento.style.top = `${y + ajusteVertical(medido.letra, medido.linea)}pt`;
    hoja.append(elemento);
  }

  /** Texto de un solo renglón ubicado por su línea base. */
  private rotular(hoja: HTMLElement, texto: string, base: number, letra: number, posicion: { izquierda?: number; derecha?: number }) {
    const elemento = this.documento.createElement('div');
    elemento.className = 'suelto';
    elemento.textContent = texto;
    const linea = letra * 1.15;
    elemento.style.cssText = `font-size:${letra}pt;line-height:${linea}pt;top:${base - letra * 0.938 + ajusteVertical(letra, linea)}pt;${
      posicion.derecha === undefined ? `left:${posicion.izquierda}pt` : `right:${posicion.derecha}pt`}`;
    hoja.append(elemento);
  }

  // ---------------------------------------------------------------- Hojas

  private crearHoja(formato: Formato, numero: number): HTMLElement {
    const hoja = this.documento.createElement('div');
    hoja.className = `hoja ${formato.clase}`;
    if (numero > 1 || !this.contenido.portada) {
      hoja.append(this.crearLogo(logoEncabezado, formato.logo, LOGO_ENCABEZADO.y, LOGO_ENCABEZADO.ancho, LOGO_ENCABEZADO.alto));
      this.contenido.encabezado.forEach((renglon, indice) =>
        this.rotular(hoja, renglon, TEXTO_ENCABEZADO.base + indice * TEXTO_ENCABEZADO.linea, 8, { izquierda: formato.logo + TEXTO_ENCABEZADO.x }));
      this.rotular(hoja, String(numero), formato.alto - PIE_BASE, LETRA, { derecha: formato.ancho - formato.derecha });
    }
    this.rotular(hoja, this.impreso, formato.alto - PIE_BASE, 8, { izquierda: formato.izquierda });
    return hoja;
  }

  private crearLogo(origen: string, x: number, y: number, ancho: number, alto: number): HTMLElement {
    const logo = this.documento.createElement('img');
    logo.src = new URL(origen, window.location.href).href;
    logo.alt = 'Universidad Católica de El Salvador';
    logo.style.cssText = `left:${x}pt;top:${y}pt;width:${ancho}pt;height:${alto}pt`;
    return logo;
  }

  private get alto() {
    return this.formato.abajo - this.formato.arriba;
  }

  private get hojaActual(): HTMLElement {
    if (!this.hoja) {
      this.hoja = this.crearHoja(this.formato, this.primeraPagina + this.hojas.length);
      this.hojas.push(this.hoja);
      this.y = 0;
      this.notasHoja = [];
      this.figuras = [];
      this.lineas.clear();
    }
    return this.hoja;
  }

  private cerrarHoja() {
    if (!this.hoja) return;
    const { hoja, formato } = this;
    if (this.notasHoja.length > 0) {
      let y = formato.abajo - this.altoNotas(this.notasHoja) + SEPARADOR_NOTAS;
      const raya = y - SEPARADOR_NOTAS + 8.5;
      this.figuras.push(`<path d="M${formato.izquierda} ${raya}h144" stroke="black" stroke-width="0.6"/>`);
      for (const nota of this.notasHoja) {
        const medido = this.notas.get(nota);
        if (!medido) continue;
        this.colocar(hoja, medido.elemento.cloneNode(true) as HTMLElement, formato.izquierda, y, medido);
        y += medido.lineas * LINEA_NOTA;
      }
    }
    this.trazarLineas();
    if (this.figuras.length > 0) {
      hoja.insertAdjacentHTML('afterbegin',
        `<svg xmlns="http://www.w3.org/2000/svg" width="${formato.ancho}pt" height="${formato.alto}pt" viewBox="0 0 ${formato.ancho} ${formato.alto}" fill="none">${this.figuras.join('')}</svg>`);
    }
    this.hoja = null;
    this.y = 0;
    this.notasHoja = [];
  }

  private altoNotas(notas: number[]): number {
    if (notas.length === 0) return 0;
    return SEPARADOR_NOTAS
      + notas.reduce((total, nota) => total + (this.notas.get(nota)?.lineas ?? 0) * LINEA_NOTA, 0);
  }

  /** ¿Cabe algo que termina en `fin`, junto con las notas que cita? */
  private cabe(fin: number, notas: number[] = []): boolean {
    return fin + this.altoNotas([...this.notasHoja, ...notas]) <= this.alto + 0.05;
  }

  private rectangulo(x0: number, y0: number, x1: number, y1: number, fondo?: string) {
    const arriba = this.formato.arriba + y0;
    const abajo = this.formato.arriba + y1;
    if (fondo) {
      this.figuras.push(`<rect x="${x0}" y="${arriba}" width="${x1 - x0}" height="${y1 - y0}" fill="${fondo}"/>`);
    }
    for (const y of [arriba, abajo]) this.anotarLinea('H', y, x0, x1);
    for (const x of [x0, x1]) this.anotarLinea('V', x, arriba, abajo);
  }

  private anotarLinea(sentido: 'H' | 'V', posicion: number, desde: number, hasta: number) {
    const clave = `${sentido}${posicion.toFixed(2)}`;
    this.lineas.set(clave, [...(this.lineas.get(clave) ?? []), [desde, hasta]]);
  }

  /** Dos celdas vecinas comparten línea: se dibuja una sola vez para que no se vea más gruesa. */
  private trazarLineas() {
    let trazos = '';
    const medio = TRAZO / 2;
    for (const [clave, tramos] of this.lineas) {
      const posicion = clave.slice(1);
      const unidos: [number, number][] = [];
      for (const [desde, hasta] of tramos.sort((a, b) => a[0] - b[0])) {
        const anterior = unidos[unidos.length - 1];
        if (anterior && desde <= anterior[1] + 0.02) anterior[1] = Math.max(anterior[1], hasta);
        else unidos.push([desde, hasta]);
      }
      for (const [desde, hasta] of unidos) {
        trazos += clave[0] === 'H'
          ? `M${(desde - medio).toFixed(2)} ${posicion}H${(hasta + medio).toFixed(2)}`
          : `M${posicion} ${(desde - medio).toFixed(2)}V${(hasta + medio).toFixed(2)}`;
      }
    }
    if (trazos) this.figuras.push(`<path d="${trazos}" stroke="black" stroke-width="${TRAZO}"/>`);
    this.lineas.clear();
  }

  // ---------------------------------------------------------------- Contenido

  private distribuir() {
    this.contenido.bloques.forEach((bloque, indice) => {
      if (bloque.tipo === 'salto') {
        this.cerrarHoja();
        this.formato = bloque.horizontal ? HORIZONTAL : VERTICAL;
      } else if (bloque.tipo === 'texto') {
        this.ponerTexto(indice);
      } else if (bloque.tipo === 'datos') {
        const columnas = bloque.columnas.map((columna) => ({ ...columna, tramos: this.tramosDe(columna.parrafos) }));
        const alto = Math.max(...columnas.map((columna) => altoTramos(columna.tramos)));
        const notas = columnas.flatMap((columna) => notasDe(columna.tramos));
        if (this.hoja && !this.cabe(this.y + bloque.antes + alto - LINEA + LINEA_SENCILLA, notas)) this.cerrarHoja();
        const hoja = this.hojaActual;
        if (this.y > 0) this.y += bloque.antes;
        for (const columna of columnas) this.ponerTramos(hoja, columna.tramos, this.formato.izquierda + columna.x, this.y);
        this.notasHoja.push(...notas);
        this.y += alto;
      } else if (bloque.tipo === 'imagen') {
        const { ancho, alto } = this.tamanoImagen(bloque);
        if (this.hoja && !this.cabe(this.y + bloque.antes + alto)) this.cerrarHoja();
        const hoja = this.hojaActual;
        if (this.y > 0) this.y += bloque.antes;
        const imagen = this.documento.createElement('img');
        imagen.src = bloque.imagen.src;
        const libre = this.formato.derecha - this.formato.izquierda - ancho;
        imagen.style.cssText = `left:${this.formato.izquierda + libre / 2}pt;top:${this.formato.arriba + this.y}pt;width:${ancho}pt;height:${alto}pt`;
        hoja.append(imagen);
        this.y += alto;
      } else {
        this.ponerTabla(bloque);
      }
    });
    this.cerrarHoja();
  }

  private tramosDe(parrafos: Parrafo[]): Tramo[] {
    return parrafos.flatMap((parrafo) => {
      const medido = this.medidos.get(parrafo);
      return medido ? [completo(medido)] : [];
    });
  }

  private ponerTramos(hoja: HTMLElement, tramos: Tramo[], x: number, y: number) {
    let actual = y;
    for (const tramo of tramos) {
      this.colocar(hoja, this.copiarTramo(tramo), x, this.formato.arriba + actual, tramo.medido);
      actual += (tramo.hasta - tramo.desde) * tramo.medido.linea;
    }
  }

  private tamanoImagen({ imagen, altoMaximo }: { imagen: HTMLImageElement; altoMaximo: number }) {
    const anchoTexto = this.formato.derecha - this.formato.izquierda;
    const escala = Math.min(anchoTexto / imagen.naturalWidth, altoMaximo / imagen.naturalHeight);
    return { ancho: imagen.naturalWidth * escala, alto: imagen.naturalHeight * escala };
  }

  /** Lo mínimo que debe acompañar a un título para no dejarlo solo al final de la hoja. */
  private minimo(indice: number): { alto: number; notas: number[] } {
    const bloque = this.contenido.bloques[indice];
    if (!bloque || bloque.tipo === 'salto') return { alto: 0, notas: [] };
    if (bloque.tipo === 'texto') {
      const medido = this.medidos.get(bloque.parrafo)!;
      const lineas = bloque.junto || medido.lineas <= 3 ? medido.lineas : 2;
      const siguiente = bloque.junto ? this.minimo(indice + 1) : { alto: 0, notas: [] };
      return {
        alto: bloque.antes + bloque.arriba + lineas * medido.linea + siguiente.alto,
        notas: [...medido.notas.slice(0, lineas).flat(), ...siguiente.notas],
      };
    }
    if (bloque.tipo === 'imagen') return { alto: bloque.antes + this.tamanoImagen(bloque).alto, notas: [] };
    if (bloque.tipo === 'datos') return { alto: bloque.antes + LINEA, notas: [] };
    const primera = bloque.filas[0] ? this.altoFila(bloque, 0, this.abrirFila(bloque, 0)) : 0;
    const cabecera = bloque.cabecera.altos.reduce((total, alto) => total + alto, 0);
    return { alto: bloque.antes + cabecera + (bloque.partirFilas ? Math.min(primera, 2 * LINEA) : primera), notas: [] };
  }

  private ponerTexto(indice: number) {
    const bloque = this.contenido.bloques[indice];
    if (bloque.tipo !== 'texto') return;
    const medido = this.medidos.get(bloque.parrafo)!;
    // El espacio que queda debajo del último renglón puede pasar del margen.
    const sobrante = Math.max(0, medido.linea - medido.letra * 1.15);

    if (bloque.junto && this.hoja && this.y > 0) {
      const { alto, notas } = this.minimo(indice);
      if (!this.cabe(this.y + alto - sobrante, notas)) this.cerrarHoja();
    }

    let desde = 0;
    while (desde < medido.lineas) {
      const hoja = this.hojaActual;
      const inicio = this.y + (this.y > 0 && desde === 0 ? bloque.antes : 0) + (desde === 0 ? bloque.arriba : 0);
      const restantes = medido.lineas - desde;
      let cantidad = restantes;
      while (cantidad > 0 && !this.cabe(
        inicio + cantidad * medido.linea - sobrante,
        medido.notas.slice(desde, desde + cantidad).flat(),
      )) cantidad -= 1;
      // Nunca queda un renglón suelto al final ni al comienzo de una hoja.
      if (cantidad < restantes) {
        cantidad = Math.min(cantidad, restantes - 2);
        if (cantidad < 2) {
          if (this.y > 0) {
            this.cerrarHoja();
            continue;
          }
          cantidad = Math.min(restantes, Math.max(1, cantidad));
        }
      }
      const tramo = { medido, desde, hasta: desde + cantidad };
      const copia = this.copiarTramo(tramo);
      if (desde === 0 && bloque.ancla) {
        copia.id = bloque.ancla;
        this.paginaDe.set(bloque.ancla, this.primeraPagina + this.hojas.length - 1);
      }
      this.colocar(hoja, copia, this.formato.izquierda, this.formato.arriba + inicio, medido);
      this.notasHoja.push(...notasDe([tramo]));
      this.y = inicio + cantidad * medido.linea;
      desde += cantidad;
      if (desde < medido.lineas) this.cerrarHoja();
    }
  }

  // ---------------------------------------------------------------- Tablas

  private abrirFila(tabla: BloqueTabla, indice: number): CeldaAbierta[] {
    return tabla.filas[indice].celdas.map((celda) => ({ celda, tramos: this.tramosDe(celda.parrafos) }));
  }

  private altoFila(tabla: BloqueTabla, indice: number, celdas: CeldaAbierta[]): number {
    const grupos = tabla.grupos.filter((grupo) => grupo.desde === indice);
    return Math.max(
      tabla.filas[indice].altoMinimo ?? 0,
      ...celdas.map((celda) => altoTramos(celda.tramos) + TRAZO),
      ...grupos.map((grupo) => altoTramos(this.tramosDe(grupo.parrafos)) + TRAZO),
    );
  }

  /** Separa lo que cabe en `disponible` de lo que continúa en la hoja siguiente. */
  private partirCelda(tramos: Tramo[], disponible: number): [Tramo[], Tramo[]] {
    const arriba: Tramo[] = [];
    const abajo: Tramo[] = [];
    let libre = disponible;
    for (const tramo of tramos) {
      const { medido, desde, hasta } = tramo;
      let caben = abajo.length > 0 ? 0 : Math.min(hasta - desde, Math.floor((libre + 0.01) / medido.linea));
      // Igual que en los párrafos: no se deja un renglón suelto en ninguna de las dos hojas.
      if (caben > 0 && caben < hasta - desde) {
        caben = Math.min(caben, hasta - desde - 2);
        if (caben < 2) caben = 0;
      }
      if (caben > 0) arriba.push({ medido, desde, hasta: desde + caben });
      if (caben < hasta - desde) abajo.push({ medido, desde: desde + caben, hasta });
      libre -= caben * medido.linea;
    }
    return [arriba, abajo];
  }

  private pintarCelda(tabla: BloqueTabla, celda: Celda, tramos: Tramo[], y0: number, y1: number) {
    const x0 = tabla.bordes[celda.columnas[0]];
    const x1 = tabla.bordes[celda.columnas[1] + 1];
    this.rectangulo(x0, y0, x1, y1, celda.fondo);
    const margen = celda.alCentro ? Math.max(0, (y1 - y0 - TRAZO - altoTramos(tramos)) / 2) : 0;
    this.ponerTramos(this.hojaActual, tramos, x0 + tabla.relleno, y0 + TRAZO / 2 + margen);
  }

  private ponerTabla(tabla: BloqueTabla) {
    const { cabecera } = tabla;
    const altoCabecera = cabecera.altos.reduce((total, alto) => total + alto, 0);
    const abiertos = new Map<Grupo, { y: number; pintado: boolean }>();

    const pintarGrupo = (grupo: Grupo, terminado: boolean) => {
      const abierto = abiertos.get(grupo);
      if (!abierto) return;
      const tramos = this.tramosDe(grupo.parrafos);
      const cabeTexto = altoTramos(tramos) <= this.y - abierto.y;
      const pintar = !abierto.pintado && (cabeTexto || terminado);
      this.pintarCelda(tabla, grupo, pintar ? tramos : [], abierto.y, this.y);
      if (pintar) this.notasHoja.push(...notasDe(tramos));
      abierto.pintado ||= pintar;
      abierto.y = 0;
      if (terminado) abiertos.delete(grupo);
    };
    const bordeExterior = (y0: number, conTope: boolean) => {
      if (!tabla.bordeDoble) return;
      const { arriba } = this.formato;
      const x = tabla.bordes[0] - 1.2;
      const tope = arriba + y0 - 1.2;
      this.anotarLinea('V', x, conTope ? tope : arriba + y0, arriba + this.y);
      if (conTope) this.anotarLinea('H', tope, x, tabla.bordes[tabla.bordes.length - 1]);
    };

    const primera = tabla.filas[0] ? this.altoFila(tabla, 0, this.abrirFila(tabla, 0)) : 0;
    const inicial = tabla.partirFilas ? Math.min(primera, 2 * LINEA) : primera;
    if (this.hoja && this.y > 0 && !this.cabe(this.y + tabla.antes + altoCabecera + inicial)) this.cerrarHoja();
    void this.hojaActual;
    if (this.y > 0) this.y += tabla.antes;

    let inicioEnHoja = this.y;
    let conTope = true;
    const topes = cabecera.altos.reduce((lista, alto) => [...lista, lista[lista.length - 1] + alto], [this.y]);
    for (const celda of cabecera.celdas) {
      const tramos = this.tramosDe(celda.parrafos);
      this.pintarCelda(tabla, celda, tramos, topes[celda.filas[0]], topes[celda.filas[1] + 1]);
    }
    this.y += altoCabecera;

    const cambiarHoja = () => {
      for (const grupo of [...abiertos.keys()]) pintarGrupo(grupo, false);
      bordeExterior(inicioEnHoja, conTope);
      conTope = false;
      this.cerrarHoja();
      void this.hojaActual;
      inicioEnHoja = 0;
    };

    tabla.filas.forEach((_, indice) => {
      let celdas = this.abrirFila(tabla, indice);
      let altoMinimo = this.altoFila(tabla, indice, celdas);
      let iniciada = false;
      while (celdas.length > 0) {
        const notas = celdas.flatMap((celda) => notasDe(celda.tramos));
        const enteras = celdas;
        const alto = Math.max(altoMinimo, ...enteras.map((celda) => altoTramos(celda.tramos) + TRAZO));
        let partes: [Tramo[], Tramo[]][] = [];
        let altoParte = alto;
        if (!this.cabe(this.y + alto, notas)) {
          // Al partir una fila cambian las notas que quedan en la hoja, y con ellas el espacio.
          let disponible = this.alto - this.altoNotas(this.notasHoja) - this.y - TRAZO;
          for (let intento = 0; intento < 4; intento += 1) {
            const espacio = disponible;
            partes = enteras.map((celda) => this.partirCelda(celda.tramos, espacio));
            const suyas = partes.flatMap(([arriba]) => notasDe(arriba));
            const nuevo = this.alto - this.altoNotas([...this.notasHoja, ...suyas]) - this.y - TRAZO;
            if (nuevo >= disponible - 0.01) break;
            disponible = nuevo;
          }
          altoParte = Math.max(0, ...partes.map(([arriba]) => altoTramos(arriba) + TRAZO));
          const hojaVacia = this.y === 0;
          if (!hojaVacia && (!tabla.partirFilas || altoParte < 2 * LINEA)) {
            cambiarHoja();
            continue;
          }
          if (hojaVacia && altoParte <= TRAZO) partes = [];
        }
        if (!iniciada) {
          tabla.grupos.filter((grupo) => grupo.desde === indice)
            .forEach((grupo) => abiertos.set(grupo, { y: this.y, pintado: false }));
          iniciada = true;
        }
        const partida = partes.some(([, abajo]) => abajo.length > 0);
        if (!partida) altoParte = alto;
        enteras.forEach(({ celda, tramos }, posicion) => {
          const propios = partida ? partes[posicion][0] : tramos;
          this.pintarCelda(tabla, celda, propios, this.y, this.y + altoParte);
          this.notasHoja.push(...notasDe(propios));
        });
        this.y += altoParte;
        if (!partida) break;
        celdas = enteras.map(({ celda }, posicion) => ({ celda, tramos: partes[posicion][1] }));
        altoMinimo = 0;
        cambiarHoja();
      }
      tabla.grupos.filter((grupo) => grupo.hasta === indice).forEach((grupo) => pintarGrupo(grupo, true));
    });
    bordeExterior(inicioEnHoja, conTope);
  }

  // ---------------------------------------------------------------- Portada e índice

  private crearPortada(): HTMLElement {
    const hoja = this.crearHoja(VERTICAL, 1);
    hoja.append(this.crearLogo(logoPortada, LOGO_PORTADA.x, LOGO_PORTADA.y, LOGO_PORTADA.ancho, LOGO_PORTADA.alto));
    let y = LOGO_PORTADA.texto;
    for (const renglon of this.contenido.portada?.renglones ?? []) {
      if (renglon) {
        const elemento = this.crearParrafo({ texto: renglon, negrita: true, ajustarLetras: true, letra: 20, linea: LOGO_PORTADA.linea, alineacion: 'center' });
        elemento.style.width = `${VERTICAL.derecha - VERTICAL.izquierda}pt`;
        this.medidor.append(elemento);
        const lineas = Math.max(1, Math.round(elemento.getBoundingClientRect().height / PX / LOGO_PORTADA.linea));
        this.colocar(hoja, elemento, VERTICAL.izquierda, y, { letra: 20, linea: LOGO_PORTADA.linea });
        y += lineas * LOGO_PORTADA.linea;
      } else {
        y += LOGO_PORTADA.linea;
      }
    }
    return hoja;
  }

  private repartirIndice() {
    interface Renglon { elemento: HTMLElement; y: number; lineas: number; fin: number; ancla: string }
    const paginas: Renglon[][] = [];
    const { indice } = this.contenido;
    if (indice.length === 0) return paginas;
    const ancho = VERTICAL.derecha - VERTICAL.izquierda;
    const elementos = indice.map((entrada) => {
      const separado = entrada.sangriaTexto > entrada.sangria;
      const elemento = this.crearParrafo({
        texto: !separado && entrada.numero ? `${entrada.numero} ${entrada.texto}` : entrada.texto,
        sangria: entrada.sangria,
        ...(separado && entrada.numero
          ? { marca: entrada.numero, sangriaMarca: entrada.sangria - entrada.sangriaTexto }
          : {}),
      });
      elemento.style.width = `${ancho}pt`;
      this.medidor.append(elemento);
      return elemento;
    });
    const digito = this.anchoDe('0');
    let y = LINEA + 11.3;
    elementos.forEach((elemento, posicion) => {
      const caja = elemento.getBoundingClientRect();
      let lineas = Math.max(1, Math.round(caja.height / PX / LINEA));
      const rango = this.documento.createRange();
      rango.selectNodeContents(elemento);
      const rects = [...rango.getClientRects()].filter((rect) => rect.width > 0);
      let fin = (rects[rects.length - 1].right - caja.left) / PX;
      // Sin lugar para los puntos y el número, estos bajan a otro renglón.
      if (fin > ancho - 3 * digito - 12) {
        lineas += 1;
        fin = indice[posicion].sangria;
      }
      if (paginas.length === 0) paginas.push([]);
      if (y + (lineas - 1) * LINEA + LINEA_SENCILLA > VERTICAL.abajo - VERTICAL.arriba) {
        paginas.push([]);
        y = 0;
      }
      paginas[paginas.length - 1].push({ elemento, y, lineas, fin, ancla: indice[posicion].ancla });
      y += lineas * LINEA;
    });
    return paginas;
  }

  private anchoDe(texto: string): number {
    const elemento = this.documento.createElement('span');
    elemento.className = 'suelto';
    elemento.textContent = texto.repeat(100);
    this.medidor.append(elemento);
    const ancho = elemento.getBoundingClientRect().width / PX / 100;
    elemento.remove();
    return ancho;
  }

  private crearIndice(paginas: ReturnType<Maquetador['repartirIndice']>): HTMLElement[] {
    const punto = this.anchoDe('.');
    const digito = this.anchoDe('0');
    const ancho = VERTICAL.derecha - VERTICAL.izquierda;
    const anterior = this.contenido.portada ? 2 : 1;
    return paginas.map((renglones, indice) => {
      const hoja = this.crearHoja(VERTICAL, anterior + indice);
      if (indice === 0) {
        const titulo = this.crearParrafo({ texto: 'ÍNDICE', negrita: true, alineacion: 'center' });
        titulo.style.width = `${ancho}pt`;
        this.colocar(hoja, titulo, VERTICAL.izquierda, VERTICAL.arriba, { letra: LETRA, linea: LINEA });
      }
      for (const { elemento, y, lineas, fin, ancla } of renglones) {
        const enlace = this.documento.createElement('a');
        enlace.href = `#${ancla}`;
        enlace.style.cssText = `display:block;left:${VERTICAL.izquierda}pt;top:${VERTICAL.arriba + y + ajusteVertical(LETRA, LINEA)}pt;width:${ancho}pt;height:${lineas * LINEA}pt`;
        elemento.style.position = 'absolute';
        const numero = String(this.paginaDe.get(ancla) ?? '');
        const puntos = Math.max(0, Math.floor((ancho - fin - numero.length * digito - 1) / punto));
        const guia = this.documento.createElement('span');
        guia.className = 'suelto';
        guia.textContent = '.'.repeat(puntos) + numero;
        guia.style.cssText = `position:absolute;right:0;top:${(lineas - 1) * LINEA}pt`;
        enlace.append(elemento, guia);
        hoja.append(enlace);
      }
      return hoja;
    });
  }
}
