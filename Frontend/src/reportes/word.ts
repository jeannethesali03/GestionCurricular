import {
  LINEA_SENCILLA, indiceNota,
  type Alineacion, type BloqueDatos, type BloqueImagen, type BloqueTabla, type Celda, type ContenidoReporte,
  type EntradaIndice, type Parrafo, type Tipografia,
} from './bloques';
import { esperarImagen } from './constructor';
import {
  HORIZONTAL, LOGO_ENCABEZADO, LOGO_PORTADA, PIE_BASE, TEXTO_ENCABEZADO, VERTICAL, formatearFechaHora,
  type Formato,
} from './medidas';
import logoEncabezado from '../assets/reportes/encabezado.png';
import logoPortada from '../assets/reportes/portada.png';
import { crearZip } from './zip';

// Word mide en vigésimos de punto (dxa) y las imágenes en EMU.
const dxa = (puntos: number) => Math.round(puntos * 20);
const emu = (puntos: number) => Math.round(puntos * 12700);
const LETRA = 12;
/** Alto natural de un renglón de Arial o Times New Roman respecto al tamaño de letra. */
const ALTO_NATURAL = 1.15;
const TIPO_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const RELACIONES = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const ESPACIOS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
  + ` xmlns:r="${RELACIONES}"`
  + ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'
  + ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
  + ' xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapar = (texto: string) => texto
  // Caracteres de control que el XML no admite.
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
  .replace(/[&<>"]/g, (letra) => ESCAPES[letra]);

const ALINEACIONES: Record<Alineacion, string> = { justify: 'both', left: 'left', center: 'center' };

interface FormatoLetra {
  letra?: number;
  negrita?: boolean;
  cursiva?: boolean;
  subrayado?: boolean;
  ajustarLetras?: boolean;
  /** Espacio adicional entre caracteres, en puntos. */
  expandir?: number;
}

function propiedadesLetra(formato: FormatoLetra): string {
  const { letra = LETRA } = formato;
  const contenido = (formato.negrita ? '<w:b/><w:bCs/>' : '')
    + (formato.cursiva ? '<w:i/><w:iCs/>' : '')
    + (formato.expandir ? `<w:spacing w:val="${dxa(formato.expandir)}"/>` : '')
    + (formato.ajustarLetras ? '<w:kern w:val="2"/>' : '')
    + (letra === LETRA ? '' : `<w:sz w:val="${letra * 2}"/><w:szCs w:val="${letra * 2}"/>`)
    + (formato.subrayado ? '<w:u w:val="single"/>' : '');
  return contenido ? `<w:rPr>${contenido}</w:rPr>` : '';
}

const tramo = (texto: string, formato: FormatoLetra = {}) =>
  (texto ? `<w:r>${propiedadesLetra(formato)}<w:t xml:space="preserve">${escapar(texto)}</w:t></w:r>` : '');
const tabulador = (formato: FormatoLetra = {}) => `<w:r>${propiedadesLetra(formato)}<w:tab/></w:r>`;
const campo = (instruccion: string, valor: string, formato: FormatoLetra = {}) => {
  const marca = (tipo: string) => `<w:r>${propiedadesLetra(formato)}<w:fldChar w:fldCharType="${tipo}"/></w:r>`;
  return `${marca('begin')}<w:r>${propiedadesLetra(formato)}<w:instrText xml:space="preserve"> ${instruccion} </w:instrText></w:r>`
    + `${marca('separate')}${tramo(valor, formato)}${marca('end')}`;
};

/** Párrafo de Word. Se escribe al final porque un bloque posterior puede cambiarle espacio o sección. */
interface ParrafoWord {
  contenido: string;
  estilo?: string;
  conSiguiente?: boolean;
  nuevaPagina?: boolean;
  tabuladores?: string;
  antes?: number;
  despues?: number;
  /** Múltiplo del renglón sencillo. */
  interlineado?: number;
  /** Alto fijo, para los párrafos que Word exige pero no deben ocupar lugar. */
  altoExacto?: number;
  izquierda?: number;
  derecha?: number;
  /** Negativo: el primer renglón empieza antes que los demás. */
  primerRenglon?: number;
  alineacion?: Alineacion;
  seccion?: string;
}

function escribirParrafo(parrafo: ParrafoWord): string {
  const {
    antes = 0, despues = 0, interlineado = 1, altoExacto, izquierda = 0, derecha = 0, primerRenglon = 0,
  } = parrafo;
  const linea = altoExacto === undefined
    ? `w:line="${Math.round(interlineado * 240)}" w:lineRule="auto"`
    : `w:line="${dxa(altoExacto)}" w:lineRule="exact"`;
  const primero = primerRenglon < 0
    ? ` w:hanging="${dxa(-primerRenglon)}"`
    : ` w:firstLine="${dxa(primerRenglon)}"`;
  return '<w:p><w:pPr>'
    + (parrafo.estilo ? `<w:pStyle w:val="${parrafo.estilo}"/>` : '')
    + (parrafo.conSiguiente ? '<w:keepNext/>' : '')
    + (parrafo.nuevaPagina ? '<w:pageBreakBefore/>' : '')
    + (parrafo.tabuladores ? `<w:tabs>${parrafo.tabuladores}</w:tabs>` : '')
    + `<w:spacing w:before="${dxa(antes)}" w:after="${dxa(despues)}" ${linea}/>`
    + (izquierda || derecha || primerRenglon
      ? `<w:ind w:left="${dxa(izquierda)}" w:right="${dxa(derecha)}"${primero}/>` : '')
    + `<w:jc w:val="${ALINEACIONES[parrafo.alineacion ?? 'justify']}"/>`
    + (parrafo.seccion ?? '')
    + `</w:pPr>${parrafo.contenido}</w:p>`;
}

/** Párrafo casi sin alto: Word necesita uno después de una tabla para cerrar una sección. */
const parrafoMinimo = (): ParrafoWord => ({ contenido: '', altoExacto: 1 });

type Nodo = ParrafoWord | string;

class DocumentoWord {
  private readonly contenido: ContenidoReporte;
  private readonly paginas: ReadonlyMap<string, number>;
  private readonly tipografia: Tipografia;
  private readonly impreso: string;
  private readonly nodos: Nodo[] = [];
  private readonly notas: string[] = [];
  private readonly enlaces = { document: new Map<string, string>(), footnotes: new Map<string, string>() };
  private readonly medios: { ruta: string; datos: Uint8Array<ArrayBuffer> }[] = [];
  private readonly entradas: Map<string, { numero: number; entrada: EntradaIndice }>;
  private readonly lienzo = document.createElement('canvas').getContext('2d');
  private formato: Formato = VERTICAL;
  private dibujos = 0;

  constructor(
    contenido: ContenidoReporte, tipografia: Tipografia, fecha: Date, paginas: ReadonlyMap<string, number>,
  ) {
    this.contenido = contenido;
    this.tipografia = tipografia;
    this.paginas = paginas;
    this.impreso = `Impreso: ${formatearFechaHora(fecha)}`;
    this.entradas = new Map(contenido.indice.map((entrada, numero) => [entrada.ancla, { numero, entrada }]));
  }

  async crear(fecha: Date): Promise<Blob> {
    const { portada, indice } = this.contenido;
    const logo = await this.agregarImagen(logoEncabezado);
    if (portada) await this.agregarPortada(portada.renglones);
    if (indice.length > 0) this.agregarIndice(Boolean(portada));
    await this.agregarBloques();
    const cuerpo = this.nodos.map((nodo) => (typeof nodo === 'string' ? nodo : escribirParrafo(nodo))).join('')
      + this.seccion(this.formato, !this.nodos.some((nodo) => typeof nodo !== 'string' && nodo.seccion));

    const tipoRelacion = (tipo: string) => `${RELACIONES}/${tipo}`;
    const relacion = (id: string, tipo: string, destino: string, externo = false) =>
      `<Relationship Id="${id}" Type="${tipoRelacion(tipo)}" Target="${escapar(destino)}"${externo ? ' TargetMode="External"' : ''}/>`;
    const relaciones = (contenido: string) =>
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${contenido}</Relationships>`;
    const externas = (enlaces: Map<string, string>) =>
      [...enlaces].map(([url, id]) => relacion(id, 'hyperlink', url, true)).join('');
    const imagenes = this.medios.map(({ ruta }, posicion) => relacion(`rIdImg${posicion + 1}`, 'image', ruta)).join('');
    const parte = (nombre: string) => `application/vnd.openxmlformats-officedocument.wordprocessingml.${nombre}+xml`;
    const marcos = ['Vertical', 'Horizontal', 'Vacio'];

    const tipos = `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
      + '<Default Extension="jpeg" ContentType="image/jpeg"/>'
      + `<Override PartName="/word/document.xml" ContentType="${parte('document.main')}"/>`
      + ['styles', 'settings', 'footnotes'].map((nombre) => `<Override PartName="/word/${nombre}.xml" ContentType="${parte(nombre)}"/>`).join('')
      + marcos.map((nombre) => `<Override PartName="/word/header${nombre}.xml" ContentType="${parte('header')}"/>`
        + `<Override PartName="/word/footer${nombre}.xml" ContentType="${parte('footer')}"/>`).join('')
      + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';

    return crearZip([
      { ruta: '[Content_Types].xml', datos: tipos },
      {
        ruta: '_rels/.rels',
        datos: relaciones(relacion('rId1', 'officeDocument', 'word/document.xml')
          + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'),
      },
      { ruta: 'docProps/core.xml', datos: this.propiedades(fecha) },
      { ruta: 'word/document.xml', datos: `${XML}<w:document ${ESPACIOS}><w:body>${cuerpo}</w:body></w:document>` },
      {
        ruta: 'word/_rels/document.xml.rels',
        datos: relaciones(
          ['styles', 'settings', 'footnotes'].map((nombre) => relacion(`rId_${nombre}`, nombre, `${nombre}.xml`)).join('')
          + marcos.map((nombre) => relacion(`rIdH${nombre}`, 'header', `header${nombre}.xml`)
            + relacion(`rIdF${nombre}`, 'footer', `footer${nombre}.xml`)).join('')
          + imagenes + externas(this.enlaces.document),
        ),
      },
      { ruta: 'word/styles.xml', datos: this.estilos() },
      {
        ruta: 'word/settings.xml',
        datos: `${XML}<w:settings ${ESPACIOS}><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/>`
          + '<w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr>'
          + '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>'
          + '<w:themeFontLang w:val="es-SV"/><w:decimalSymbol w:val="."/><w:listSeparator w:val=","/></w:settings>',
      },
      { ruta: 'word/footnotes.xml', datos: this.notasAlPie() },
      { ruta: 'word/_rels/footnotes.xml.rels', datos: relaciones(externas(this.enlaces.footnotes)) },
      ...([['Vertical', VERTICAL], ['Horizontal', HORIZONTAL]] as const).flatMap(([nombre, formato]) => [
        { ruta: `word/header${nombre}.xml`, datos: this.encabezado(formato, logo) },
        { ruta: `word/_rels/header${nombre}.xml.rels`, datos: relaciones(imagenes) },
        { ruta: `word/footer${nombre}.xml`, datos: this.pie(formato, true) },
      ]),
      { ruta: 'word/headerVacio.xml', datos: `${XML}<w:hdr ${ESPACIOS}><w:p/></w:hdr>` },
      { ruta: 'word/footerVacio.xml', datos: this.pie(VERTICAL, false) },
      ...this.medios.map(({ ruta, datos }) => ({ ruta: `word/${ruta}`, datos })),
    ], TIPO_DOCX, fecha);
  }

  // ---------------------------------------------------------------- Textos

  /** Texto con sus notas al pie y sus enlaces. */
  private textos(texto: string, formato: FormatoLetra, parte: 'document' | 'footnotes' = 'document'): string {
    const patron = /([\ue000-\uf8ff])|(https?:\/\/[^\s\ue000-\uf8ff]*[^\s\ue000-\uf8ff.,;:)\]])/g;
    let resultado = '';
    let ultimo = 0;
    for (const hallado of texto.matchAll(patron)) {
      resultado += tramo(texto.slice(ultimo, hallado.index), formato);
      if (hallado[1]) {
        this.notas.push(this.contenido.notas[indiceNota(hallado[1])] ?? '');
        resultado += `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${this.notas.length}"/></w:r>`;
      } else {
        const enlaces = this.enlaces[parte];
        if (!enlaces.has(hallado[2])) enlaces.set(hallado[2], `rIdUrl${enlaces.size + 1}`);
        resultado += `<w:hyperlink r:id="${enlaces.get(hallado[2])}" w:history="1">${tramo(hallado[2], formato)}</w:hyperlink>`;
      }
      ultimo = hallado.index + hallado[0].length;
    }
    return resultado + tramo(texto.slice(ultimo), formato);
  }

  private anchoTexto(texto: string, formato: FormatoLetra): number {
    if (!this.lienzo) return texto.length * LETRA * 0.5;
    this.lienzo.font = `${formato.negrita ? 'bold ' : ''}100px "${this.tipografia}"`;
    return (this.lienzo.measureText(texto).width / 100) * (formato.letra ?? LETRA);
  }

  private convertir(parrafo: Parrafo): ParrafoWord {
    const letra = parrafo.letra ?? LETRA;
    const formato: FormatoLetra = { ...parrafo, letra };
    const base: ParrafoWord = {
      contenido: this.textos(parrafo.texto, formato),
      interlineado: (parrafo.linea ?? LINEA_SENCILLA * 1.5) / (letra * ALTO_NATURAL),
      alineacion: parrafo.alineacion,
      izquierda: parrafo.sangria,
      primerRenglon: parrafo.primerRenglon,
    };
    if (!parrafo.marca) return base;
    const posicion = parrafo.sangriaMarca ?? 0;
    if (posicion < 0) {
      // En un título centrado un tabulador movería el texto: el espacio se ensancha a la medida.
      const expandir = Math.max(0, -posicion - this.anchoTexto(`${parrafo.marca} `, formato));
      base.contenido = tramo(parrafo.marca, formato) + tramo(' ', { ...formato, expandir }) + base.contenido;
    } else {
      base.contenido = tramo(parrafo.marca, formato) + tabulador(formato) + base.contenido;
      base.primerRenglon = posicion - (parrafo.sangria ?? 0);
    }
    return base;
  }

  // ---------------------------------------------------------------- Contenido

  private async agregarBloques() {
    const { bloques } = this.contenido;
    let inicio = this.nodos.length === 0;
    let nuevaPagina = false;
    const ultimoParrafo = (): ParrafoWord => {
      const ultimo = this.nodos[this.nodos.length - 1];
      if (ultimo && typeof ultimo !== 'string') return ultimo;
      const minimo = parrafoMinimo();
      this.nodos.push(minimo);
      return minimo;
    };
    /** Al comienzo de una página se descarta el espacio previo, igual que en el PDF. */
    const alComenzar = (antes: number, arriba = 0) => {
      const espacio = { antes: arriba + (inicio ? 0 : antes), nuevaPagina };
      inicio = false;
      nuevaPagina = false;
      return espacio;
    };

    for (let indice = 0; indice < bloques.length; indice += 1) {
      const bloque = bloques[indice];
      if (bloque.tipo === 'salto') {
        const siguiente = bloque.horizontal ? HORIZONTAL : VERTICAL;
        if (this.nodos.length > 0) {
          if (siguiente === this.formato) nuevaPagina = true;
          else {
            ultimoParrafo().seccion = this.seccion(
              this.formato, !this.nodos.some((nodo) => typeof nodo !== 'string' && nodo.seccion),
            );
          }
        }
        this.formato = siguiente;
        inicio = true;
      } else if (bloque.tipo === 'texto') {
        let { arriba } = bloque;
        if (nuevaPagina && arriba > 0) {
          // Word descarta el espacio previo de un párrafo que abre página: se deja un renglón vacío.
          this.nodos.push({ contenido: '', altoExacto: arriba, conSiguiente: true, nuevaPagina });
          nuevaPagina = false;
          arriba = 0;
        }
        const parrafo: ParrafoWord = {
          ...this.convertir(bloque.parrafo), ...alComenzar(bloque.antes, arriba), conSiguiente: bloque.junto,
        };
        if (bloque.parrafo.sinCorte) Object.assign(parrafo, { izquierda: -10, derecha: -10 });
        const titulo = bloque.ancla ? this.entradas.get(bloque.ancla) : undefined;
        if (titulo) {
          parrafo.estilo = `Heading${titulo.entrada.sangria / 12 + 1}`;
          const id = titulo.numero + 1;
          parrafo.contenido = `<w:bookmarkStart w:id="${id}" w:name="${this.marcador(titulo.numero)}"/>${parrafo.contenido}<w:bookmarkEnd w:id="${id}"/>`;
        }
        this.nodos.push(parrafo);
      } else if (bloque.tipo === 'imagen') {
        this.nodos.push({ ...await this.imagen(bloque), ...alComenzar(bloque.antes) });
      } else {
        // El espacio previo de una tabla se le da al párrafo anterior: Word no lo permite en la tabla.
        const { antes } = alComenzar(bloque.antes);
        if (antes > 0 || typeof this.nodos[this.nodos.length - 1] === 'string') ultimoParrafo().despues = antes;
        if (bloque.tipo === 'tabla') this.nodos.push(this.tabla(bloque));
        else {
          const filas: BloqueDatos[] = [bloque];
          for (let otro = bloques[indice + 1]; otro?.tipo === 'datos'; otro = bloques[indice + 1]) {
            filas.push(otro);
            indice += 1;
          }
          this.nodos.push(this.datos(filas));
        }
      }
    }
    if (typeof this.nodos[this.nodos.length - 1] === 'string') this.nodos.push(parrafoMinimo());
  }

  private propiedadesTabla(anchos: number[], sangria: number, extra: string, relleno: number): string {
    return `<w:tblPr><w:tblW w:w="${anchos.reduce((total, ancho) => total + ancho, 0)}" w:type="dxa"/>`
      + `<w:tblInd w:w="${dxa(sangria)}" w:type="dxa"/>${extra}<w:tblLayout w:type="fixed"/>`
      + `<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="${dxa(relleno)}" w:type="dxa"/>`
      + `<w:bottom w:w="0" w:type="dxa"/><w:right w:w="${dxa(relleno)}" w:type="dxa"/></w:tblCellMar></w:tblPr>`
      + `<w:tblGrid>${anchos.map((ancho) => `<w:gridCol w:w="${ancho}"/>`).join('')}</w:tblGrid>`;
  }

  /** Lista de datos ("1.1. Nombre … : …") como tabla sin bordes. */
  private datos(filas: BloqueDatos[]): string {
    const { columnas } = filas[0];
    const fin = this.formato.derecha - this.formato.izquierda;
    const anchos = columnas.map((columna, indice) => dxa((columnas[indice + 1]?.x ?? fin) - columna.x));
    return `<w:tbl>${this.propiedadesTabla(anchos, columnas[0].x, '', 0)}${filas.map((fila) =>
      `<w:tr><w:trPr><w:cantSplit/></w:trPr>${fila.columnas.map((columna, indice) =>
        `<w:tc><w:tcPr><w:tcW w:w="${anchos[indice]}" w:type="dxa"/><w:tcMar><w:right w:w="${Math.max(0, anchos[indice] - dxa(columna.ancho))}" w:type="dxa"/></w:tcMar></w:tcPr>${
          this.parrafosCelda(columna.parrafos)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
  }

  private parrafosCelda(parrafos: Parrafo[], conSiguiente = false): string {
    if (parrafos.length === 0) return escribirParrafo({ contenido: '', alineacion: 'left', conSiguiente });
    return parrafos.map((parrafo) => escribirParrafo({ ...this.convertir(parrafo), conSiguiente })).join('');
  }

  private tabla(tabla: BloqueTabla): string {
    const posiciones = tabla.bordes.map(dxa);
    const anchos = posiciones.slice(1).map((posicion, indice) => posicion - posiciones[indice]);
    const borde = (lado: string, doble = false) =>
      `<w:${lado} w:val="${doble ? 'double' : 'single'}" w:sz="4" w:space="0" w:color="000000"/>`;
    const bordes = `<w:tblBorders>${borde('top', tabla.bordeDoble)}${borde('left', tabla.bordeDoble)}${
      ['bottom', 'right', 'insideH', 'insideV'].map((lado) => borde(lado)).join('')}</w:tblBorders>`;

    interface Colocada { celda: Celda; union?: 'restart' | 'continue' }
    const escribirCelda = ({ celda, union }: Colocada, titulo: boolean) => {
      const [desde, hasta] = celda.columnas;
      const ancho = anchos.slice(desde, hasta + 1).reduce((total, valor) => total + valor, 0);
      const sinMargen = celda.parrafos.some((parrafo) => parrafo.sinCorte);
      return `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>`
        + (hasta > desde ? `<w:gridSpan w:val="${hasta - desde + 1}"/>` : '')
        + (union ? `<w:vMerge w:val="${union}"/>` : '')
        + (celda.fondo ? `<w:shd w:val="clear" w:color="auto" w:fill="${celda.fondo.slice(1).toUpperCase()}"/>` : '')
        + (sinMargen ? '<w:tcMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar>' : '')
        + (celda.alCentro ? '<w:vAlign w:val="center"/>' : '')
        + `</w:tcPr>${this.parrafosCelda(union === 'continue' ? [] : celda.parrafos, titulo)}</w:tc>`;
    };
    const escribirFila = (celdas: Colocada[], alto: number | undefined, titulo: boolean) =>
      `<w:tr><w:trPr>${titulo || !tabla.partirFilas ? '<w:cantSplit/>' : ''}${
        alto ? `<w:trHeight w:val="${dxa(alto)}" w:hRule="atLeast"/>` : ''}</w:trPr>${
        celdas.sort((a, b) => a.celda.columnas[0] - b.celda.columnas[0])
          .map((celda) => escribirCelda(celda, titulo)).join('')}</w:tr>`;
    /** Celdas que abarcan varias filas, en la fila que se está escribiendo. */
    const unida = <T extends Celda>(celda: T, desde: number, hasta: number, fila: number): Colocada[] => {
      if (fila < desde || fila > hasta) return [];
      if (desde === hasta) return [{ celda }];
      return [{ celda, union: fila === desde ? 'restart' : 'continue' }];
    };

    const { cabecera } = tabla;
    const filas = [
      ...cabecera.altos.map((alto, fila) => escribirFila(
        cabecera.celdas.flatMap((celda) => unida(celda, celda.filas[0], celda.filas[1], fila)), alto, true,
      )),
      ...tabla.filas.map((datos, fila) => escribirFila([
        ...datos.celdas.map((celda): Colocada => ({ celda })),
        ...tabla.grupos.flatMap((grupo) => unida(grupo, grupo.desde, grupo.hasta, fila)),
      ], datos.altoMinimo, false)),
    ];
    return `<w:tbl>${this.propiedadesTabla(anchos, tabla.bordes[0] - this.formato.izquierda, bordes, tabla.relleno)}${filas.join('')}</w:tbl>`;
  }

  // ---------------------------------------------------------------- Imágenes

  private async agregarImagen(origen: string | HTMLImageElement): Promise<string> {
    const url = typeof origen === 'string' ? origen : origen.src;
    let datos = await (await fetch(url)).blob();
    if (datos.type !== 'image/png' && datos.type !== 'image/jpeg') {
      // Word no abre todos los formatos de la web: los demás se convierten a PNG.
      const imagen = typeof origen === 'string' ? new Image() : origen;
      if (typeof origen === 'string') imagen.src = origen;
      await esperarImagen(imagen);
      const lienzo = document.createElement('canvas');
      lienzo.width = imagen.naturalWidth;
      lienzo.height = imagen.naturalHeight;
      lienzo.getContext('2d')?.drawImage(imagen, 0, 0);
      const convertida = await new Promise<Blob | null>((resolver) => lienzo.toBlob(resolver, 'image/png'));
      if (!convertida) throw new Error('No se pudo incluir una de las imágenes del plan.');
      datos = convertida;
    }
    const numero = this.medios.length + 1;
    this.medios.push({
      ruta: `media/imagen${numero}.${datos.type === 'image/jpeg' ? 'jpeg' : 'png'}`,
      datos: new Uint8Array(await datos.arrayBuffer()),
    });
    return `rIdImg${numero}`;
  }

  private grafico(imagen: string, ancho: number, alto: number, descripcion: string): string {
    const medida = `cx="${emu(ancho)}" cy="${emu(alto)}"`;
    this.dibujos += 1;
    const nombre = `id="${this.dibujos}" name="Imagen ${this.dibujos}" descr="${escapar(descripcion)}"`;
    return `<wp:docPr ${nombre}/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>`
      + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>'
      + `<pic:nvPicPr><pic:cNvPr ${nombre}/><pic:cNvPicPr/></pic:nvPicPr>`
      + `<pic:blipFill><a:blip r:embed="${imagen}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
      + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${medida}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
      + '</pic:pic></a:graphicData></a:graphic>';
  }

  /** Logo en una posición fija de la hoja, sin empujar el texto. */
  private logoFijo(imagen: string, x: number, y: number, ancho: number, alto: number): string {
    return '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251658240" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1">'
      + `<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(x)}</wp:posOffset></wp:positionH>`
      + `<wp:positionV relativeFrom="page"><wp:posOffset>${emu(y)}</wp:posOffset></wp:positionV>`
      + `<wp:extent cx="${emu(ancho)}" cy="${emu(alto)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>`
      + `${this.grafico(imagen, ancho, alto, 'Universidad Católica de El Salvador')}</wp:anchor></w:drawing></w:r>`;
  }

  private async imagen({ imagen, altoMaximo }: BloqueImagen): Promise<ParrafoWord> {
    const escala = Math.min(
      (this.formato.derecha - this.formato.izquierda) / imagen.naturalWidth, altoMaximo / imagen.naturalHeight,
    );
    const ancho = imagen.naturalWidth * escala;
    const alto = imagen.naturalHeight * escala;
    const id = await this.agregarImagen(imagen);
    return {
      alineacion: 'center',
      contenido: `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${emu(ancho)}" cy="${emu(alto)}"/>`
        + `<wp:effectExtent l="0" t="0" r="0" b="0"/>${this.grafico(id, ancho, alto, 'Imagen del plan de estudio')}</wp:inline></w:drawing></w:r>`,
    };
  }

  // ---------------------------------------------------------------- Portada e índice

  private async agregarPortada(renglones: string[]) {
    const logo = await this.agregarImagen(logoPortada);
    const formato: FormatoLetra = { letra: 20, negrita: true, ajustarLetras: true };
    renglones.forEach((renglon, indice) => this.nodos.push({
      contenido: (indice === 0
        ? this.logoFijo(logo, LOGO_PORTADA.x, LOGO_PORTADA.y, LOGO_PORTADA.ancho, LOGO_PORTADA.alto) : '')
        // Un renglón vacío conserva el tamaño de letra para medir lo mismo que los demás.
        + (renglon ? tramo(renglon, formato) : tramo('\u00a0', formato)),
      antes: indice === 0 ? LOGO_PORTADA.texto - VERTICAL.arriba : 0,
      interlineado: LOGO_PORTADA.linea / (20 * ALTO_NATURAL),
      alineacion: 'center',
    }));
  }

  private marcador(numero: number): string {
    return `_Toc${String(numero + 1).padStart(6, '0')}`;
  }

  /** Índice propio de Word: se puede actualizar si después se edita el documento. */
  private agregarIndice(nuevaPagina: boolean) {
    const { indice } = this.contenido;
    const ancho = VERTICAL.derecha - VERTICAL.izquierda;
    this.nodos.push({
      contenido: tramo('ÍNDICE', { negrita: true }), nuevaPagina, interlineado: 1.5, despues: 11.3, alineacion: 'center',
    });
    indice.forEach((entrada, numero) => {
      const separado = Boolean(entrada.numero) && entrada.sangriaTexto > entrada.sangria;
      const marcador = this.marcador(numero);
      const enlace = `<w:hyperlink w:anchor="${marcador}" w:history="1">`
        + (separado ? tramo(entrada.numero) + tabulador() : '')
        + tramo(!separado && entrada.numero ? `${entrada.numero} ${entrada.texto}` : entrada.texto)
        + `${tabulador()}${campo(`PAGEREF ${marcador} \\h`, String(this.paginas.get(entrada.ancla) ?? ''))}</w:hyperlink>`;
      const inicio = '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z </w:instrText></w:r>'
        + '<w:r><w:fldChar w:fldCharType="separate"/></w:r>';
      this.nodos.push({
        estilo: `TOC${entrada.sangria / 12 + 1}`,
        contenido: (numero === 0 ? inicio : '') + enlace
          + (numero === indice.length - 1 ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : ''),
        interlineado: 1.5,
        izquierda: entrada.sangria,
        tabuladores: (separado ? `<w:tab w:val="left" w:pos="${dxa(entrada.sangriaTexto)}"/>` : '')
          + `<w:tab w:val="right" w:leader="dot" w:pos="${dxa(ancho)}"/>`,
      });
    });
  }

  // ---------------------------------------------------------------- Partes fijas

  private seccion(formato: Formato, primera: boolean): string {
    const nombre = formato === HORIZONTAL ? 'Horizontal' : 'Vertical';
    const conPortada = primera && Boolean(this.contenido.portada);
    const referencias = ['header', 'footer'].map((parte) => {
      const id = `rId${parte === 'header' ? 'H' : 'F'}`;
      return `<w:${parte}Reference w:type="default" r:id="${id}${nombre}"/>${
        conPortada ? `<w:${parte}Reference w:type="first" r:id="${id}Vacio"/>` : ''}`;
    }).join('');
    return `<w:sectPr>${referencias}<w:type w:val="nextPage"/>`
      + `<w:pgSz w:w="${dxa(formato.ancho)}" w:h="${dxa(formato.alto)}"${formato === HORIZONTAL ? ' w:orient="landscape"' : ''}/>`
      + `<w:pgMar w:top="${dxa(formato.arriba)}" w:right="${dxa(formato.ancho - formato.derecha)}" w:bottom="${dxa(formato.alto - formato.abajo)}"`
      + ` w:left="${dxa(formato.izquierda)}" w:header="${dxa(TEXTO_ENCABEZADO.base - 7.5)}" w:footer="${dxa(PIE_BASE - 2.6)}" w:gutter="0"/>`
      + `${conPortada ? '<w:titlePg/>' : ''}</w:sectPr>`;
  }

  private encabezado(formato: Formato, logo: string): string {
    const { encabezado } = this.contenido;
    const parrafos = encabezado.map((renglon, indice) => escribirParrafo({
      contenido: (indice === 0
        ? this.logoFijo(logo, formato.logo, LOGO_ENCABEZADO.y, LOGO_ENCABEZADO.ancho, LOGO_ENCABEZADO.alto) : '')
        + tramo(renglon, { letra: 8 }),
      izquierda: formato.logo + TEXTO_ENCABEZADO.x - formato.izquierda,
      alineacion: 'left',
    }));
    return `${XML}<w:hdr ${ESPACIOS}>${parrafos.join('')}</w:hdr>`;
  }

  private pie(formato: Formato, conNumero: boolean): string {
    return `${XML}<w:ftr ${ESPACIOS}>${escribirParrafo({
      contenido: tramo(this.impreso, { letra: 8 }) + (conNumero ? tabulador() + campo('PAGE', '1') : ''),
      tabuladores: `<w:tab w:val="right" w:pos="${dxa(formato.derecha - formato.izquierda)}"/>`,
      alineacion: 'left',
    })}</w:ftr>`;
  }

  private notasAlPie(): string {
    const separador = (id: number, tipo: string, marca: string) =>
      `<w:footnote w:type="${tipo}" w:id="${id}"><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:${marca}/></w:r></w:p></w:footnote>`;
    const notas = this.notas.map((nota, indice) => `<w:footnote w:id="${indice + 1}">${escribirParrafo({
      estilo: 'FootnoteText',
      contenido: `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r>${
        tramo(' ', { letra: 10 })}${this.textos(nota, { letra: 10 }, 'footnotes')}`,
    })}</w:footnote>`).join('');
    return `${XML}<w:footnotes ${ESPACIOS}>${separador(-1, 'separator', 'separator')}${
      separador(0, 'continuationSeparator', 'continuationSeparator')}${notas}</w:footnotes>`;
  }

  private estilos(): string {
    const fuente = `w:ascii="${this.tipografia}" w:hAnsi="${this.tipografia}" w:eastAsia="${this.tipografia}" w:cs="${this.tipografia}"`;
    const estilo = (id: string, nombre: string, parrafo: string, letra = '') =>
      `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${nombre}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>`
      + `<w:uiPriority w:val="9"/><w:qFormat/><w:pPr>${parrafo}</w:pPr>${letra ? `<w:rPr>${letra}</w:rPr>` : ''}</w:style>`;
    const ancho = dxa(VERTICAL.derecha - VERTICAL.izquierda);
    const interlineado = '<w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/>';
    return `${XML}<w:styles ${ESPACIOS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts ${fuente}/><w:sz w:val="24"/><w:szCs w:val="24"/>`
      + '<w:lang w:val="es-SV" w:eastAsia="es-SV" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults>'
      + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
      + '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:semiHidden/></w:style>'
      + '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/></w:tblPr></w:style>'
      + [1, 2, 3].map((nivel) => estilo(
        `Heading${nivel}`, `heading ${nivel}`, `<w:keepNext/>${interlineado}<w:outlineLvl w:val="${nivel - 1}"/>`, '<w:b/><w:bCs/>',
      )).join('')
      + [1, 2, 3].map((nivel) => estilo(
        `TOC${nivel}`, `toc ${nivel}`,
        `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${ancho}"/></w:tabs>${interlineado}<w:ind w:left="${dxa(12 * (nivel - 1))}"/><w:jc w:val="both"/>`,
      )).join('')
      + estilo('FootnoteText', 'footnote text', '<w:jc w:val="both"/>', '<w:sz w:val="20"/><w:szCs w:val="20"/>')
      + '<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>'
      + '</w:styles>';
  }

  private propiedades(fecha: Date): string {
    const momento = `${fecha.toISOString().slice(0, 19)}Z`;
    return `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"`
      + ' xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
      + `<dc:title>${escapar(this.contenido.titulo)}</dc:title><dc:creator>Universidad Católica de El Salvador</dc:creator>`
      + `<dcterms:created xsi:type="dcterms:W3CDTF">${momento}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${momento}</dcterms:modified></cp:coreProperties>`;
  }
}

/** `paginas` son los números del índice, calculados con la misma distribución que usa el PDF. */
export const crearWord = (
  contenido: ContenidoReporte, tipografia: Tipografia, fecha: Date, paginas: ReadonlyMap<string, number>,
): Promise<Blob> => new DocumentoWord(contenido, tipografia, fecha, paginas).crear(fecha);
