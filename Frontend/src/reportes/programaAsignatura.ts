import {
  LINEA, LINEA_COMPACTA, MODALIDADES, UNIVERSIDAD, nombrarFacultad, romano,
  type ContenidoReporte, type Parrafo,
} from './bloques';
import { Constructor } from './constructor';
import type { AsignaturaDetalleApi } from '../services/asignaturasApi';

export interface DatosPrograma {
  nombreAsignatura: string;
  numeroOrden: string;
  codigoAsignatura: string;
  prerrequisitos: string[];
  horasCiclo: number;
  horasSemana: number;
  horasPracticas: number;
  duracionCicloSemana: number;
  duracionHoraClase: number;
  unidadesValorativas: number;
  /** Ciclo o ciclos en números romanos. */
  ciclo: string;
  descripcionAsignatura: string | null;
  estrategiaMetodologica: string | null;
  evaluacion: string | null;
  objetivos: { tipo: string; descripcionObjetivo: string }[];
  unidades: {
    nombre: string;
    objetivo: string | null;
    contenidos: { nombre: string; descripcion: string | null }[];
  }[];
  referencias: string[];
  fuentesElectronicas: string[];
}

const item = (numero: number, texto: string): Parrafo => ({
  texto: texto.replace(/\s+/g, ' ').trim(), marca: `${numero}.`, sangriaMarca: 18, sangria: 36,
});

/** Programa de una asignatura con el formato del apartado 15 del documento aprobado. */
export function agregarPrograma(reporte: Constructor, programa: DatosPrograma, ancla?: string) {
  const encabezado = (texto: string, antes = LINEA) =>
    reporte.parrafo({ texto, negrita: true, ajustarLetras: true, alineacion: 'left' }, { antes, junto: true });

  reporte.parrafo(
    { texto: reporte.citar(programa.nombreAsignatura), negrita: true, alineacion: 'center' },
    { junto: true, ancla },
  );

  reporte.parrafo(
    { texto: 'I. GENERALIDADES', negrita: true, ajustarLetras: true, linea: LINEA_COMPACTA, alineacion: 'left' },
    { antes: 16, junto: true },
  );
  const generalidades: [string, string][] = [
    ['Nombre de la asignatura', programa.nombreAsignatura],
    ['Número de orden', programa.numeroOrden],
    ['Código', programa.codigoAsignatura],
    ['Prerrequisito', programa.prerrequisitos.join(', ') || 'Ninguno'],
    ['Número de horas por ciclo', String(programa.horasCiclo)],
    ['Horas teóricas semanales', String(programa.horasSemana)],
    ['Horas prácticas semanales', String(programa.horasPracticas)],
    ['Duración del ciclo en semanas', String(programa.duracionCicloSemana)],
    ['Duración de la Hora Clase', `${Math.round(programa.duracionHoraClase * 60)} minutos`],
    ['Unidades Valorativas', String(programa.unidadesValorativas)],
    ['Identificación del Ciclo Académico', programa.ciclo],
  ];
  generalidades.forEach(([etiqueta, valor], indice) => {
    const parrafo = (texto: string): Parrafo[] => [{ texto, linea: LINEA_COMPACTA, alineacion: 'left' }];
    reporte.bloques.push({
      tipo: 'datos',
      antes: 0,
      columnas: [
        { x: 10.55, ancho: 30, parrafos: parrafo(`${indice + 1}.`) },
        { x: 42.35, ancho: 196, parrafos: parrafo(etiqueta) },
        { x: 241.05, ancho: 8, parrafos: parrafo(':') },
        { x: 258.85, ancho: 197, parrafos: parrafo(valor) },
      ],
    });
  });

  encabezado('II. DESCRIPCIÓN DE LA ASIGNATURA', 16);
  reporte.texto(programa.descripcionAsignatura);

  encabezado('III. OBJETIVOS DE LA ASIGNATURA');
  encabezado('GENERAL', 0);
  for (const objetivo of programa.objetivos.filter((otro) => otro.tipo === 'general')) {
    reporte.texto(objetivo.descripcionObjetivo);
  }
  const especificos = programa.objetivos.filter((otro) => otro.tipo !== 'general');
  if (especificos.length > 0) {
    encabezado('ESPECÍFICOS');
    especificos.forEach((objetivo, indice) => reporte.parrafo(item(indice + 1, objetivo.descripcionObjetivo)));
  }

  encabezado('IV. UNIDADES DIDÁCTICAS Y CONTENIDOS DE LA ASIGNATURA', 13.9);
  programa.unidades.forEach((unidad, indice) => {
    const nombre = unidad.nombre.replace(/^\s*unidad\s+(\d+|[ivxl]+)\s*[:.\-–]\s*/i, '').trim();
    encabezado(`UNIDAD ${romano(indice + 1)}: ${nombre.toLocaleUpperCase('es')}`);
    if (unidad.objetivo?.trim()) {
      encabezado('OBJETIVO:', 0);
      reporte.texto(unidad.objetivo);
    }
    if (unidad.contenidos.length > 0) {
      encabezado('CONTENIDOS:', 0);
      // Con subtemas, el formato lleva la numeración al margen y los subtemas con guion.
      const conSubtemas = unidad.contenidos.some((contenido) => contenido.descripcion?.trim());
      unidad.contenidos.forEach((contenido, numero) => {
        if (!conSubtemas) {
          reporte.parrafo(item(numero + 1, contenido.nombre));
          return;
        }
        const subtemas = (contenido.descripcion ?? '').split('\n')
          .map((renglon) => renglon.replace(/^\s*[-–•*]\s*/, '').trim()).filter(Boolean);
        reporte.parrafo({ ...item(numero + 1, contenido.nombre), sangriaMarca: 0, sangria: 13.4 }, { junto: subtemas.length > 0 });
        for (const texto of subtemas) {
          reporte.parrafo({ texto, marca: '-', sangriaMarca: 0, sangria: 14.2 });
        }
      });
    }
  });

  encabezado('V. ESTRATEGIA METODOLÓGICA');
  reporte.texto(programa.estrategiaMetodologica);
  encabezado('VI. EVALUACIÓN');
  reporte.texto(programa.evaluacion);
  encabezado('VII. REFERENCIAS BIBLIOGRÁFICAS');
  programa.referencias.forEach((referencia, indice) => reporte.parrafo(item(indice + 1, referencia)));
  if (programa.fuentesElectronicas.length > 0) {
    encabezado('Fuentes electrónicas:');
    programa.fuentesElectronicas.forEach((fuente, indice) =>
      reporte.parrafo(item(indice + 1, fuente), { antes: 6 }));
  }
}

/** Valores distintos de una asignatura que comparten varios planes: "1" o "1, 3". */
const reunir = (valores: string[]) => [...new Set(valores)].join(', ') || '-';

/** Reporte de una sola asignatura. El encabezado identifica a la asignatura, no a un plan. */
export function crearReporteAsignatura(detalle: AsignaturaDetalleApi): ContenidoReporte {
  const { asignatura } = detalle;
  const planes = [...detalle.planes].sort((a, b) => a.numeroCiclo - b.numeroCiclo || a.correlativo - b.correlativo);

  const reporte = new Constructor();
  agregarPrograma(reporte, {
    ...asignatura,
    numeroOrden: reunir(planes.map((plan) => String(plan.correlativo))),
    ciclo: reunir(planes.map((plan) => romano(plan.numeroCiclo))),
    prerrequisitos: [
      ...detalle.prerrequisitos.map((otro) => otro.nombreAsignatura),
      ...detalle.prerrequisitosNoAsignatura.map((otro) => otro.nombre),
    ],
    objetivos: detalle.objetivos,
    unidades: detalle.unidadesDidacticas,
    referencias: detalle.referenciasBibliograficas.map((otro) => otro.referencia),
    fuentesElectronicas: detalle.fuentesElectronicas.map((otro) => otro.referencia),
  });

  return {
    titulo: `${asignatura.codigoAsignatura} - ${asignatura.nombreAsignatura}`,
    encabezado: [
      UNIVERSIDAD,
      asignatura.nombreFacultad?.trim() ? nombrarFacultad(asignatura.nombreFacultad) : '',
      asignatura.nombreAsignatura,
      `Código ${asignatura.codigoAsignatura}`,
      `Modalidad ${MODALIDADES[asignatura.modalidad]}`,
    ].filter(Boolean),
    indice: [],
    bloques: reporte.bloques,
    notas: reporte.notas,
  };
}

