import {
  LINEA, LINEA_COMPACTA, LINEA_SENCILLA, MARCAS_NOTA, MODALIDADES, encabezadoDe, formatearCiclo, leerTexto, nombrarFacultad, romano,
  type Celda, type CeldaCabecera, type ContenidoReporte, type EstiloParrafo, type Fila, type Grupo, type Parrafo,
} from './bloques';
import { Constructor, cargarImagen } from './constructor';
import { agregarPrograma, type DatosPrograma } from './programaAsignatura';
import type { PlanDetalleApi, ReportePlanApi } from '../services/planesApi';

type Asignatura = ReportePlanApi['asignaturas'][number] & { numeroOrden: number };

const OSCURO = '#a6a6a6';
const MEDIO = '#bfbfbf';
const TOTAL = '#d1d1d1';
const CLARO = '#d9d9d9';

const SEDES: Record<string, { lugar: string; descripcion: string }> = {
  'santa ana': { lugar: 'Santa Ana', descripcion: 'Sede Central Santa Ana, en el departamento de Santa Ana' },
  ilobasco: { lugar: 'Ilobasco', descripcion: 'Centro Regional de Ilobasco, en el departamento de Cabañas' },
};

function ubicarSede(nombre: string | null) {
  const original = nombre?.trim() ?? '';
  const clave = Object.keys(SEDES).find((sede) => original.toLowerCase().includes(sede));
  if (clave) return SEDES[clave];
  const lugar = original.replace(/^(unicaes|sede|campus|centro regional)\s+(de\s+)?/i, '');
  return { lugar, descripcion: original };
}

/** "2027-03-01T00:00:00" → "Marzo 2027". */
function nombrarMes(fecha: string): string {
  const mes = new Date(Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)) - 1, 1)
    .toLocaleDateString('es-SV', { month: 'long' });
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${fecha.slice(0, 4)}`;
}

const celda = (columna: number | [number, number], texto: string, estilo: EstiloParrafo = {}, extra: Partial<Celda> = {}): Celda => ({
  columnas: typeof columna === 'number' ? [columna, columna] : columna,
  parrafos: texto.split('\n').filter((renglon) => renglon.trim()).map((renglon): Parrafo => ({ texto: renglon.trim(), ...estilo })),
  alCentro: true,
  ...extra,
});

const cabecera = (
  columnas: [number, number], filas: [number, number], texto: string, estilo: EstiloParrafo = {}, fondo = OSCURO,
): CeldaCabecera => ({
  ...celda(columnas, texto, { negrita: true, alineacion: 'center', ...estilo }, { fondo }), filas,
});

/** Agrupa filas seguidas con el mismo valor en una celda que las abarca. */
function agrupar<T>(elementos: T[], clave: (elemento: T) => string | number, crear: (elemento: T, numero: number) => Celda): Grupo[] {
  const grupos: Grupo[] = [];
  elementos.forEach((elemento, indice) => {
    if (indice > 0 && clave(elementos[indice - 1]) === clave(elemento)) grupos[grupos.length - 1].hasta = indice;
    else grupos.push({ ...crear(elemento, grupos.length + 1), desde: indice, hasta: indice });
  });
  return grupos;
}

const CENTRO: EstiloParrafo = { alineacion: 'center' };
const FUERTE: EstiloParrafo = { alineacion: 'center', negrita: true };
const nombrarArea = (area: string) => area.trim().replace(/s$/i, '');
const sumar = (valores: number[]) => valores.reduce((total, valor) => total + valor, 0);

export async function crearReportePlan(detalle: PlanDetalleApi, datos: ReportePlanApi, fecha = new Date()): Promise<ContenidoReporte> {
  const { plan } = detalle;
  const carrera = plan.nombreCarrera?.trim() || 'Plan de estudio';
  const facultad = plan.nombreFacultad?.trim() ? nombrarFacultad(plan.nombreFacultad) : '';
  const modalidad = MODALIDADES[plan.modalidad];
  const sede = ubicarSede(plan.nombreSede);
  const asignaturas: Asignatura[] = datos.asignaturas.map((item, indice) => ({ ...item, numeroOrden: indice + 1 }));
  const reporte = new Constructor(detalle.referenciasBibliograficas ?? []);

  agregarEspecialistas(reporte, datos);
  agregarGeneralidades(reporte, detalle, asignaturas, { carrera, facultad, modalidad, sede: sede.descripcion });

  reporte.abrirSeccion('fundamentacion');
  reporte.salto();
  reporte.titulo('2.', 'FUNDAMENTACIÓN DE LA CARRERA', { arriba: 16, sangria: 18, despues: LINEA });
  reporte.texto(plan.fundamentacion);
  reporte.cerrarSeccion();

  reporte.abrirSeccion('justificacion');
  reporte.titulo('3.', 'JUSTIFICACIÓN DE LA CARRERA', { sangria: 18, antes: 2 * LINEA });
  reporte.texto(plan.justificacion);
  reporte.cerrarSeccion();

  agregarObjetivos(reporte, detalle);
  agregarPerfiles(reporte, detalle);
  agregarPensum(reporte, asignaturas);
  await agregarMalla(reporte, plan.imagenPensum);
  agregarNormativa(reporte, detalle, asignaturas);
  agregarAbsorcion(reporte, detalle, datos, asignaturas);
  await agregarMateriales(reporte, detalle);

  reporte.abrirSeccion('practicas');
  reporte.titulo('10.', 'SERVICIO SOCIAL Y PRÁCTICAS PROFESIONALES', { antes: LINEA, sangriaIndice: 36 });
  reporte.texto(plan.servicioSocialPracticasProfesionales);
  reporte.cerrarSeccion();

  reporte.abrirSeccion('orientaciones');
  reporte.titulo('11.', 'ORIENTACIONES METODOLÓGICAS', { antes: LINEA, sangriaIndice: 36 });
  reporte.texto(plan.orientacionMetodologica);
  reporte.elementos(detalle.orientacionesMetodologicas ?? [], { separarPrimero: Boolean(plan.orientacionMetodologica?.trim()) });
  reporte.cerrarSeccion();

  agregarEvaluacion(reporte, detalle);
  agregarPermanencia(reporte, detalle);
  agregarTematicas(reporte, detalle, asignaturas);
  agregarProgramas(reporte, asignaturas);
  agregarActividades(reporte, detalle);
  agregarCongruencia(reporte, detalle);

  const mes = fecha.toLocaleDateString('es-SV', { month: 'long' }).toLocaleUpperCase('es');
  return {
    titulo: `Plan de estudio - ${carrera}`,
    portada: {
      renglones: [
        'UNIVERSIDAD CATÓLICA DE EL SALVADOR', facultad.toLocaleUpperCase('es'), '',
        'PLAN DE ESTUDIO', carrera.toLocaleUpperCase('es'), '',
        `MODALIDAD: ${modalidad.toLocaleUpperCase('es')}`,
        `VIGENCIA DEL CICLO ${formatearCiclo(plan.cicloInicio, '–')} AL CICLO ${formatearCiclo(plan.cicloFin, '–')}`, '',
        `${mes}, ${fecha.getFullYear()}`, '',
        `${sede.lugar.toLocaleUpperCase('es')}${sede.lugar ? ', ' : ''}EL SALVADOR`,
      ],
    },
    encabezado: encabezadoDe({
      facultad: plan.nombreFacultad, carrera, modalidad: plan.modalidad, cicloInicio: plan.cicloInicio, cicloFin: plan.cicloFin,
    }),
    indice: reporte.indice,
    bloques: reporte.bloques,
    notas: reporte.notas,
  };
}

function agregarEspecialistas(reporte: Constructor, { especialistas }: ReportePlanApi) {
  reporte.salto();
  reporte.titulo('', 'CUADRO RESUMEN DE ESPECIALISTAS QUE PARTICIPARON EN EL DISEÑO CURRICULAR', { despues: 0, sangriaIndice: 0 });
  const sencillo: EstiloParrafo = { linea: LINEA_SENCILLA };
  reporte.tabla({
    bordes: [85.2, 199.3, 313.1, 427.2, 541],
    cabecera: {
      altos: [41.9],
      celdas: ['Especialista', 'Grado Académico', 'Experiencia en Educación Superior', 'Área de participación']
        .map((texto, columna) => cabecera([columna, columna], [0, 0], texto, sencillo, TOTAL)),
    },
    filas: especialistas.map((persona) => ({
      celdas: [
        celda(0, persona.nombreCompleto, sencillo),
        celda(1, persona.gradoAcademico, sencillo),
        celda(2, String(persona.experienciaEducacionSuperior), { ...sencillo, ...CENTRO }),
        celda(3, [
          persona.participaEnPlan ? 'Desarrollo del plan de estudio' : '',
          persona.asignaturas.length > 0 ? `Desarrollo de asignaturas: ${persona.asignaturas.join(', ')}` : '',
        ].join('\n'), sencillo),
      ],
    })),
    partirFilas: true,
  });
}

function agregarGeneralidades(
  reporte: Constructor, detalle: PlanDetalleApi, asignaturas: Asignatura[],
  datos: { carrera: string; facultad: string; modalidad: string; sede: string },
) {
  const { plan } = detalle;
  reporte.abrirSeccion('generalidades-carrera');
  reporte.salto();
  reporte.titulo('1.', 'GENERALIDADES DE LA CARRERA', { arriba: 16, sangria: 18 });
  const filas: [string, string][] = [
    ['Nombre de la carrera', datos.carrera],
    ['Requisitos de ingreso', reporte.citar(plan.requisitosIngreso)],
    ['Título a otorgar', reporte.citar(plan.tituloOtorgar)],
    ['Vigencia en ciclos y años de inicio y finalización', `${formatearCiclo(plan.cicloInicio)} al ${formatearCiclo(plan.cicloFin)}`],
    ['Duración del ciclo en semanas', reporte.citar(plan.duracionSemanas?.replace(/^\s*(\d+)\s+semanas?\s*$/i, '$1'))],
    ['Número de asignaturas', String(asignaturas.length)],
    ['Número de Unidades Valorativas', String(sumar(asignaturas.map((item) => item.unidadesValorativas)))],
    ['Modalidad de entrega', datos.modalidad],
    ['Sede y Centro Regional donde se impartirá', `Universidad Católica de El Salvador (UNICAES)${datos.sede ? `, ${datos.sede}` : ''}`],
    ['Otras instituciones donde se impartirá la carrera', 'No Aplica'],
    ['Unidad responsable', datos.facultad],
  ];
  const espacio = reporte.tomarEspacio();
  filas.forEach(([etiqueta, valor], indice) => {
    const parrafos = leerTexto(valor).map(({ parrafo }) => parrafo);
    reporte.bloques.push({
      tipo: 'datos',
      antes: indice === 0 ? espacio : 0,
      columnas: [
        { x: 5.95, ancho: 34, parrafos: [{ texto: `1.${indice + 1}.`, alineacion: 'left' }] },
        { x: 42.05, ancho: 172, parrafos: [{ texto: etiqueta }] },
        { x: 225.05, ancho: 8, parrafos: [{ texto: ':', alineacion: 'left' }] },
        { x: 239.05, ancho: 211.2, parrafos },
      ],
    });
  });
  reporte.cerrarSeccion();
}

function agregarObjetivos(reporte: Constructor, detalle: PlanDetalleApi) {
  const objetivos = detalle.objetivosCarrera ?? [];
  const encabezado = (texto: string, antes = 0) =>
    reporte.parrafo({ texto, negrita: true, alineacion: 'left' }, { antes, junto: true });
  reporte.abrirSeccion('objetivos-carrera');
  reporte.titulo('4.', 'OBJETIVOS DE LA CARRERA', { sangria: 18, antes: 2 * LINEA, despues: 14 });
  encabezado('OBJETIVO GENERAL');
  objetivos.filter((item) => item.tipo === 'general').forEach((item) => reporte.texto(item.descripcionObjetivo));
  const especificos = objetivos.filter((item) => item.tipo === 'especifico');
  if (especificos.length > 0) {
    encabezado('OBJETIVOS ESPECÍFICOS', LINEA);
    especificos.forEach((item, indice) => reporte.parrafo({
      texto: reporte.citar(item.descripcionObjetivo).replace(/\s+/g, ' ').trim(),
      marca: `${indice + 1}.`, sangriaMarca: 0, sangria: 18,
    }, { antes: LINEA }));
  }
  reporte.cerrarSeccion();
}

function agregarPerfiles(reporte: Constructor, detalle: PlanDetalleApi) {
  const perfiles = detalle.perfilesCurriculares ?? [];
  const ingreso = perfiles.flatMap((perfil) => perfil.perfilesIngreso);
  const egreso = perfiles.flatMap((perfil) => perfil.perfilesEgreso);

  reporte.titulo('5.', 'PERFIL DE INGRESO', { antes: LINEA });
  reporte.subtitulo('5.1-', 'CRITERIOS DE SELECCIÓN DE ESTUDIANTES', { despues: 24 });
  reporte.texto(detalle.plan.requisitosIngreso);
  reporte.abrirSeccion('perfil-ingreso');
  reporte.subtitulo('5.2-', 'CONOCIMIENTOS, HABILIDADES, ACTITUDES Y VALORES REQUERIDOS', { antes: LINEA, despues: 24 });
  reporte.elementos(ingreso);
  reporte.cerrarSeccion();

  // Los elementos titulados como roles o funciones van en su propio apartado.
  const esRol = (item: { nombre: string | null }) => /^\s*(rol(es)?|funci[oó]n(es)?)\b/i.test(item.nombre ?? '');
  const roles = egreso.filter(esRol);
  reporte.abrirSeccion('perfil-profesional');
  reporte.titulo('6.', 'PERFIL PROFESIONAL QUE SE PRETENDE FORMAR', { antes: LINEA, despues: 12.8 });
  reporte.subtitulo('6.1-', 'ÁMBITOS DE DESEMPEÑO', { despues: 24 });
  reporte.elementos(egreso.filter((item) => !esRol(item)));
  if (roles.length > 0) {
    reporte.subtitulo('6.2-', 'ROLES Y FUNCIONES ASOCIADOS AL CONTEXTO LABORAL', { antes: LINEA, despues: 24 });
    reporte.elementos(roles);
  }
  reporte.cerrarSeccion();
}

function horasPorCiclo(item: Asignatura) {
  const distancia = detectarDistancia(item);
  const teoricas = item.horasSemana * item.duracionCicloSemana;
  const practicas = item.horasPracticas * item.duracionCicloSemana;
  return {
    teoricas: distancia ? 0 : teoricas, teoricasDistancia: distancia ? teoricas : 0,
    practicas: distancia ? 0 : practicas, practicasDistancia: distancia ? practicas : 0,
  };
}
const detectarDistancia = (item: Asignatura) => item.modalidad === 'nopresencial';

function agregarPensum(reporte: Constructor, asignaturas: Asignatura[]) {
  const areas = ['Básica', 'Humanística', 'Técnica']
    .filter((area) => asignaturas.some((item) => nombrarArea(item.areaFormacion) === area));
  reporte.abrirSeccion('programas-asignatura');
  reporte.titulo('7.', 'ORGANIZACIÓN DEL PENSUM', { antes: LINEA });
  const cantidad = ['', 'un área', 'dos áreas', 'tres áreas'][areas.length] || 'las áreas';
  reporte.parrafo({ texto: `El plan de estudio está diseñado para desarrollar ${cantidad} de formación:` }, { junto: true });
  for (const area of areas) {
    reporte.parrafo({ texto: area, marca: '-', sangriaMarca: 18, sangria: 36, linea: LINEA_COMPACTA });
  }

  // 7.1 Cuadro resumen
  const compacto: EstiloParrafo = { linea: LINEA_COMPACTA };
  const centrado: EstiloParrafo = { ...compacto, ...CENTRO };
  const fuerte: EstiloParrafo = { ...compacto, ...FUERTE };
  const filas: Fila[] = [];
  const grupos: Grupo[] = [];
  const numero = (valor: number) => (valor > 0 ? String(valor) : '-');
  for (const ciclo of [...new Set(asignaturas.map((item) => item.numeroCiclo))]) {
    const delCiclo = asignaturas.filter((item) => item.numeroCiclo === ciclo);
    grupos.push({ ...celda(0, romano(ciclo), centrado), desde: filas.length, hasta: filas.length + delCiclo.length - 1 });
    const arriba = { alCentro: false };
    for (const item of delCiclo) {
      const horas = horasPorCiclo(item);
      filas.push({
        altoMinimo: 24.3,
        celdas: [
          celda(1, String(item.numeroOrden), centrado, arriba),
          celda(2, item.codigoAsignatura, { ...compacto, alineacion: 'left' }, arriba),
          celda(3, nombrarArea(item.areaFormacion), { ...compacto, alineacion: 'left' }, arriba),
          celda(4, reporte.citar(item.nombreAsignatura), compacto, arriba),
          celda(5, item.prerrequisitos.join(', ') || 'Ninguno', compacto, arriba),
          celda(6, numero(horas.teoricas), centrado), celda(7, numero(horas.teoricasDistancia), centrado),
          celda(8, numero(horas.practicas), centrado), celda(9, numero(horas.practicasDistancia), centrado),
          celda(10, String(item.horasCiclo), centrado), celda(11, String(item.unidadesValorativas), centrado),
        ],
      });
    }
    filas.push(filaTotales('THC', delCiclo, { fuerte, centrado, conUnidades: false }));
  }
  filas.push(filaTotales('TOTAL DE LA CARRERA', asignaturas, { fuerte, centrado, conUnidades: true }));

  reporte.salto(true);
  reporte.subtitulo('7.1-', 'CUADRO RESUMEN DE PENSUM (CRP)');
  const encabezados: CeldaCabecera[] = [
    ...['CICLO', 'No.', 'CÓDIGO', 'AF', 'ASIGNATURA', 'PRERREQUISITO']
      .map((texto, columna) => cabecera([columna, columna], [0, 1], texto, { ...compacto, sinCorte: true })),
    cabecera([6, 7], [0, 0], 'HTC', compacto), cabecera([8, 9], [0, 0], 'HPC', compacto),
    ...['P', 'NP', 'P', 'NP'].map((texto, indice) => cabecera([6 + indice, 6 + indice], [1, 1], texto, compacto, CLARO)),
    cabecera([10, 10], [0, 1], 'THA', compacto), cabecera([11, 11], [0, 1], 'UV', compacto),
  ];
  reporte.tabla({
    bordes: [72.7, 116.5, 142.7, 198.5, 273.2, 435.4, 541.6, 575.3, 600, 633.6, 660.1, 693.9, 720.9],
    cabecera: { altos: [23.2, 27.4], celdas: encabezados },
    filas, grupos, antes: 1.2, relleno: 2.6, bordeDoble: true,
  });
  reporte.parrafo({ texto: 'REFERENCIAS:', negrita: true, subrayado: true, linea: LINEA_COMPACTA }, { antes: 2 * LINEA, junto: true });
  for (const texto of [
    'AF: Área de formación', 'HTC: Horas Teóricas por Ciclo', 'HPC: Horas Prácticas por Ciclo', 'P: Presencial', 'NP: No presencial',
    'HPCC: Horas Prácticas Clínicas por Ciclo', 'THA: Total de Horas por Asignatura', 'THC: Total de Horas por Ciclo', 'UV: Unidades Valorativas',
  ]) reporte.parrafo({ texto, linea: LINEA_COMPACTA });
  reporte.cerrarSeccion();

  agregarAreas(reporte, asignaturas);
}

function filaTotales(
  titulo: string, asignaturas: Asignatura[],
  { fuerte, centrado, conUnidades }: { fuerte: EstiloParrafo; centrado: EstiloParrafo; conUnidades: boolean },
): Fila {
  const horas = asignaturas.map(horasPorCiclo);
  const gris = { fondo: TOTAL };
  const vacio = conUnidades ? '' : '-';
  const numero = (valor: number) => (valor > 0 ? String(valor) : vacio);
  return {
    altoMinimo: conUnidades ? 21.8 : 16.6,
    celdas: [
      celda([0, 5], titulo, fuerte, gris),
      celda(6, numero(sumar(horas.map((item) => item.teoricas))), centrado, gris),
      celda(7, numero(sumar(horas.map((item) => item.teoricasDistancia))), centrado, gris),
      celda(8, numero(sumar(horas.map((item) => item.practicas))), centrado, gris),
      celda(9, numero(sumar(horas.map((item) => item.practicasDistancia))), centrado, gris),
      celda(10, String(sumar(asignaturas.map((item) => item.horasCiclo))), centrado, gris),
      celda(11, conUnidades ? String(sumar(asignaturas.map((item) => item.unidadesValorativas))) : '', centrado, gris),
    ],
  };
}

function agregarAreas(reporte: Constructor, asignaturas: Asignatura[]) {
  const totalHoras = sumar(asignaturas.map((item) => item.horasCiclo));
  const filas: Fila[] = [];
  const grupos: Grupo[] = [];
  const resumen = (titulo: string, lista: Asignatura[]): Fila => {
    const horas = sumar(lista.map((item) => item.horasCiclo));
    return {
      altoMinimo: 22,
      celdas: [
        celda(0, titulo, { negrita: true, alineacion: 'left' }), celda(1, ''),
        celda(2, String(lista.length), FUERTE),
        celda(3, String(sumar(lista.map((item) => item.unidadesValorativas))), FUERTE),
        celda(4, String(horas), FUERTE),
        celda(5, totalHoras > 0 ? `${Math.round((horas / totalHoras) * 100)}%` : '', FUERTE),
      ],
    };
  };
  for (const area of ['Humanística', 'Básica', 'Técnica']) {
    const delArea = asignaturas.filter((item) => nombrarArea(item.areaFormacion) === area);
    if (delArea.length === 0) continue;
    const limites = { desde: filas.length, hasta: filas.length + delArea.length - 1 };
    grupos.push({ ...celda(0, area.toLocaleUpperCase('es'), CENTRO), ...limites }, { ...celda(5, ''), ...limites });
    for (const item of delArea) {
      filas.push({
        altoMinimo: 22,
        celdas: [
          celda(1, String(item.numeroOrden), CENTRO), celda(2, item.nombreAsignatura, CENTRO),
          celda(3, String(item.unidadesValorativas), CENTRO), celda(4, String(item.horasCiclo), CENTRO),
        ],
      });
    }
    filas.push(resumen('SUBTOTAL', delArea));
  }
  filas.push(resumen('TOTAL', asignaturas));

  reporte.salto(true);
  reporte.subtitulo('7.2-', 'ASIGNATURAS POR ÁREA DE FORMACIÓN', { arriba: 16, despues: 16 });
  reporte.parrafo({ texto: 'Cuadro resumen por áreas de formación', negrita: true }, { junto: true });
  reporte.tabla({
    bordes: [36.6, 159.3, 284.3, 409.1, 528.3, 627.2, 755.6],
    cabecera: {
      altos: [104.1],
      celdas: [
        'ÁREAS DE FORMACIÓN Y DESCRIPCIÓN', 'NÚMERO DE ORDEN DE LAS ASIGNATURAS', 'LISTADO DE ASIGNATURAS',
        'UNIDADES VALORATIVAS', 'NÚMERO DE HORAS', 'CARGA ACADÉMICA HORARIA, EXPRESADA EN PORCENTAJES',
      ].map((texto, columna) => cabecera([columna, columna], [0, 0], texto)),
    },
    filas, grupos, antes: 8.9,
  });
}

async function agregarMalla(reporte: Constructor, imagenPensum: string | null) {
  reporte.salto(true);
  reporte.subtitulo('7.3-', 'MALLA CURRICULAR');
  const imagen = imagenPensum ? await cargarImagen(imagenPensum) : null;
  if (imagen) reporte.imagen(imagen, 428, 4);
}

function agregarNormativa(reporte: Constructor, detalle: PlanDetalleApi, asignaturas: Asignatura[]) {
  const { plan } = detalle;
  reporte.abrirSeccion('estructura-curricular');

  // Los renglones que nombran una asignatura del plan pasan al cuadro; el resto queda como texto.
  const simplificar = (texto: string) => texto.replace(MARCAS_NOTA, '').trim().replace(/[.;,]$/, '').toLocaleLowerCase('es');
  const enCuadro: { asignatura: Asignatura; notas: string }[] = [];
  const parrafos = leerTexto(reporte.citar(plan.asignaturasCicloExtraordinario)).filter(({ parrafo }) => {
    const texto = simplificar(parrafo.texto);
    const asignatura = asignaturas.find((item) => [
      item.nombreAsignatura, item.codigoAsignatura,
      `${item.codigoAsignatura} ${item.nombreAsignatura}`, `${item.codigoAsignatura} - ${item.nombreAsignatura}`,
    ].some((nombre) => simplificar(nombre) === texto));
    if (!asignatura) return true;
    enCuadro.push({ asignatura, notas: (parrafo.texto.match(MARCAS_NOTA) ?? []).join('') });
    return false;
  });

  reporte.salto(true);
  reporte.subtitulo('7.4-', 'ASIGNATURAS DE CICLO EXTRAORDINARIO', { sangria: 36, sangriaIndice: 48 });
  parrafos.forEach(({ parrafo, antes }) => reporte.parrafo(parrafo, { antes }));
  if (enCuadro.length > 0) {
    if (!parrafos.some(({ parrafo }) => parrafo.texto.replace(MARCAS_NOTA, '').endsWith(':'))) {
      reporte.parrafo(
        { texto: 'Las asignaturas a desarrollar en ciclo extraordinario se presentan en el siguiente cuadro:' },
        { antes: parrafos.length > 0 ? LINEA : 0, junto: true },
      );
    }
    const orden = enCuadro.sort((a, b) => a.asignatura.numeroOrden - b.asignatura.numeroOrden);
    reporte.tabla({
      bordes: [71, 111.4, 296.1, 342.9, 393.5, 445.1, 496.9, 580.5, 721.4],
      cabecera: {
        altos: [21.2, 21.2],
        celdas: [
          cabecera([0, 7], [0, 0], 'Asignaturas para ciclo extraordinario'),
          ...['Nº', 'Asignatura', 'UV', 'HTS', 'HPS', 'THC', 'Código', 'Prerrequisito']
            .map((texto, columna) => cabecera([columna, columna], [1, 1], texto, {}, CLARO)),
        ],
      },
      filas: orden.map(({ asignatura: item, notas }) => ({
        celdas: [
          celda(0, String(item.numeroOrden), CENTRO, { alCentro: false }), celda(1, item.nombreAsignatura + notas),
          ...[item.unidadesValorativas, item.horasSemana, item.horasPracticas, item.horasCiclo]
            .map((valor, indice) => celda(2 + indice, String(valor), CENTRO, { alCentro: false })),
          celda(6, item.codigoAsignatura, CENTRO, { alCentro: false }),
          celda(7, item.prerrequisitos.join(', ') || 'Ninguno', CENTRO, { alCentro: false }),
        ],
      })),
    });
    ['REFERENCIAS:', 'THC: Total de Horas por Ciclo', 'HTS: Horas Teóricas Semanales', 'HPS: Horas Prácticas Semanales', 'UV: Unidades Valorativas']
      .forEach((texto, indice) => reporte.parrafo({ texto }, { antes: indice === 0 ? LINEA : 0, junto: indice === 0 }));
  }

  reporte.salto();
  reporte.subtitulo('7.5-', 'PROCEDIMIENTO PARA ESTUDIANTES CON ESTUDIOS SUPERIORES EN EL EXTRANJERO QUE INGRESAN POR EQUIVALENCIAS', { despues: 16, sangria: 36, enRenglon: true });
  reporte.texto(plan.ingresosEquivalenciasExtranjero);
  reporte.parrafo(
    { texto: 'CORRESPONDENCIA DE EQUIVALENCIAS DE CRÉDITOS ACADÉMICOS POR UNIDADES VALORATIVAS', negrita: true, linea: LINEA_COMPACTA },
    { antes: LINEA, junto: true },
  );
  reporte.texto(plan.equivalenciaCreditosUvs, { antes: 16 });
  agregarCreditos(reporte);
  reporte.cerrarSeccion();
}

/** Correspondencia entre créditos de 27 horas y unidades valorativas de 20 horas. */
function agregarCreditos(reporte: Constructor) {
  const estilo: EstiloParrafo = { letra: 7, linea: 12.1, alineacion: 'center' };
  const rotulo: EstiloParrafo = { ...estilo, sangria: 3.3, alineacion: 'left', negrita: true };
  const creditos = Array.from({ length: 15 }, (_, indice) => indice + 1);
  // Valores enteros que fija el documento aprobado para cada cantidad de créditos.
  const unidades = [1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15, 16, 17, 19, 20];
  const fila = (titulo: string, valores: number[], horas: number): Fila => ({
    altoMinimo: 38.3,
    celdas: [
      celda(0, titulo, rotulo, { alCentro: false }),
      ...valores.map((valor, indice) => celda(indice + 1, `${valor}\n(${valor * horas}h)`, estilo, { alCentro: false })),
    ],
  });
  reporte.tabla({
    bordes: [62, 110.2, 137.4, 164.6, 191.7, 222.9, 253.9, 284.9, 315.9, 347.1, 378.1, 409.1, 440.2, 471.3, 502.4, 533.4, 564.4],
    filas: [fila('Crédito\nAcadémico', creditos, 27), fila('Unidad\nValorativa', unidades, 20)],
    antes: 20.6, relleno: 2,
  });
}

function agregarAbsorcion(reporte: Constructor, detalle: PlanDetalleApi, datos: ReportePlanApi, asignaturas: Asignatura[]) {
  const { plan } = detalle;
  reporte.abrirSeccion('plan-absorcion');
  reporte.salto();
  reporte.titulo('8.', 'PLAN DE ABSORCIÓN');
  reporte.subtitulo('8.1-', 'POLÍTICAS DE ABSORCIÓN', { despues: 16 });
  reporte.texto(plan.politicasAbsorcion);

  // Todas las asignaturas del plan: las que no absorben a otra se corresponden consigo mismas.
  const filas = asignaturas
    .map((actual) => ({ actual, anterior: datos.absorbidas.find((item) => item.idAsignaturaAbsorbe === actual.idAsignatura) }))
    .sort((a, b) => (a.anterior?.correlativo ?? 999) - (b.anterior?.correlativo ?? 999) || a.actual.numeroOrden - b.actual.numeroOrden);
  const absorciones = filas.flatMap(({ anterior, actual }) => (anterior && !anterior.esLaMisma ? [{ anterior, actual }] : []));
  const vigente = datos.absorbidas.find((item) => item.cicloInicio && item.cicloFin);
  const periodo = (inicio: string, fin: string) => `(${formatearCiclo(inicio, '-')} – ${formatearCiclo(fin, '-')})`;
  const periodoVigente = vigente?.cicloInicio && vigente.cicloFin ? ` ${periodo(vigente.cicloInicio, vigente.cicloFin)}` : '';
  const periodoPropuesto = ` ${periodo(plan.cicloInicio, plan.cicloFin)}`;

  reporte.salto(true);
  reporte.subtitulo('8.2-', 'TABLA DE ABSORCIÓN');
  if (filas.length > 0) {
    const once: EstiloParrafo = { letra: 11, linea: 18.97, alineacion: 'center' };
    const diez: EstiloParrafo = { letra: 10, linea: 17.25 };
    const once1: EstiloParrafo = { letra: 11, linea: 18.97 };
    const columnas = ['Ciclo', 'Nº de orden', 'Código', 'Nombre de Asignatura', 'Prerrequisito', 'U.V'];
    reporte.tabla({
      bordes: [38, 77.6, 116.6, 173.8, 276.5, 367.3, 395.9, 431.7, 470.9, 528.5, 623, 725.4, 754],
      cabecera: {
        altos: [19.5, 38.4],
        celdas: [
          cabecera([0, 5], [0, 0], `Plan de estudio vigente${periodoVigente}`, once1, MEDIO),
          cabecera([6, 11], [0, 0], `Plan de estudio propuesto${periodoPropuesto}`, once1, MEDIO),
          ...[0, 6].flatMap((inicio) => columnas.map((texto, indice) =>
            cabecera([inicio + indice, inicio + indice], [1, 1], texto, indice === 1 || indice === 5 ? diez : once1, MEDIO))),
        ],
      },
      filas: filas.map(({ anterior, actual }) => ({
        celdas: [
          celda(1, String(anterior?.correlativo ?? '-'), once),
          celda(2, anterior?.codigoAsignatura ?? '-', once), celda(3, anterior ? reporte.citar(anterior.nombreAsignatura) : '-', once),
          celda(4, anterior ? anterior.prerrequisitos.join(', ') || 'Ninguno' : '-', once), celda(5, String(anterior?.unidadesValorativas ?? '-'), once),
          celda(6, romano(actual.numeroCiclo), once), celda(7, String(actual.numeroOrden), once),
          celda(8, actual.codigoAsignatura, once), celda(9, reporte.citar(actual.nombreAsignatura), once),
          celda(10, actual.prerrequisitos.join(', ') || 'Ninguno', once), celda(11, String(actual.unidadesValorativas), once),
        ],
      })),
      grupos: agrupar(filas, ({ anterior }) => anterior?.numeroCiclo ?? 0,
        ({ anterior }) => celda(0, anterior?.numeroCiclo ? romano(anterior.numeroCiclo) : '-', once)),
      relleno: 3,
    });
  }

  const cambios = detalle.matricesCambios?.length
    ? detalle.matricesCambios.map((item) => ({
      cambio: item.cambio ?? '', vigente: item.planVigente ?? '', actualizado: item.planActualizado ?? '', justificacion: item.justificacion ?? '',
    }))
    : [{
      cambio: 'Cambios en Pensum (Módulos nuevos, eliminados, fusionados, secuenciación, prerrequisitos, etc.)',
      vigente: absorciones.map(({ anterior }) => anterior.nombreAsignatura).join('\n'),
      actualizado: absorciones.map(({ actual }) => actual.nombreAsignatura).join('\n'),
      justificacion: plan.justificacionAbsorcion ?? '',
    }];
  const anios = (inicio: string, fin: string) => `(${inicio.slice(-4)}-${fin.slice(-4)})`;
  reporte.salto(true);
  reporte.subtitulo('8.3-', 'MATRIZ DE CAMBIOS SIGNIFICATIVOS ENTRE PLANES');
  reporte.tabla({
    bordes: [52.8, 264.3, 428.3, 588.4, 739.4],
    cabecera: {
      altos: [41.8],
      celdas: [
        'Cambios realizados al Plan de estudio (apartados)',
        `Plan de estudio vigente${vigente?.cicloInicio && vigente.cicloFin ? ` ${anios(vigente.cicloInicio, vigente.cicloFin)}` : ''}`,
        `Plan de estudio actualizado ${anios(plan.cicloInicio, plan.cicloFin)}`, 'Justificación',
      ].map((texto, columna) => cabecera([columna, columna], [0, 0], texto)),
    },
    filas: cambios.map((item) => ({
      celdas: [
        celda(1, item.vigente || 'N/A', CENTRO), celda(2, item.actualizado || 'N/A', CENTRO),
        celda(3, reporte.citar(item.justificacion) || 'N/A', item.justificacion ? {} : CENTRO),
      ],
    })),
    grupos: agrupar(cambios, (item) => item.cambio, (item, numero) => celda(0, `${numero}. ${item.cambio}`)),
    partirFilas: true,
  });
  // Un cuadro no admite más texto: las citas sin ubicar quedan junto al subtítulo.
  reporte.cerrarSeccion();
}

async function agregarMateriales(reporte: Constructor, detalle: PlanDetalleApi) {
  const materiales = detalle.materialesDidacticos ?? [];
  const imagenes = await Promise.all(materiales.map((item) => (item.imagen ? cargarImagen(item.imagen) : null)));
  reporte.abrirSeccion('materiales');
  reporte.salto();
  reporte.titulo('9.', 'MATERIALES DIDÁCTICOS DISPONIBLES PARA DOCENTES Y ESTUDIANTES', { sangria: 18, primerRenglon: -18, despues: 14.8 });
  reporte.elementos(materiales, {
    alTerminar: (indice) => {
      const imagen = imagenes[indice];
      if (imagen) reporte.imagen(imagen, 330);
    },
  });
  reporte.cerrarSeccion();
}

function agregarEvaluacion(reporte: Constructor, detalle: PlanDetalleApi) {
  const evaluaciones = detalle.evaluacionesAprendizaje ?? [];
  const esLineamiento = (item: { nombre: string | null }) => /lineamiento/i.test(item.nombre ?? '');
  const lineamientos = evaluaciones.filter(esLineamiento);
  reporte.abrirSeccion('evaluacion-aprendizajes');
  reporte.titulo('12.', 'SISTEMA DE EVALUACIÓN DE LOS APRENDIZAJES', { antes: LINEA, sangriaIndice: 36 });
  reporte.subtitulo('12.1-', 'ORIENTACIONES GENERALES DE EVALUACIÓN', { sangria: 36, sangriaIndice: 60, despues: 24 });
  reporte.elementos(evaluaciones.filter((item) => !esLineamiento(item)));
  if (lineamientos.length > 0) {
    reporte.subtitulo('12.2-', 'LINEAMIENTOS INSTITUCIONALES', { antes: LINEA, sangria: 36, sangriaIndice: 60, despues: 24 });
    reporte.elementos(lineamientos);
  }
  reporte.cerrarSeccion();
}

function agregarPermanencia(reporte: Constructor, detalle: PlanDetalleApi) {
  const requisitos = detalle.requisitosPermanenciaGraduacion ?? [];
  const tipo = (nombre: string | null) => {
    if (/\bCUM\b|alternativa/i.test(nombre ?? '')) return 'cum';
    if (/graduaci[oó]n|egres/i.test(nombre ?? '')) return 'graduacion';
    return 'general';
  };
  const deTipo = (buscado: string) => requisitos.filter((item) => tipo(item.nombre) === buscado);
  reporte.abrirSeccion('permanencia');
  reporte.titulo('13.', 'CONDICIONES Y REQUISITOS DE PERMANENCIA Y GRADUACIÓN DE ESTUDIANTES', { antes: LINEA, sangriaIndice: 36 });
  reporte.texto(detalle.plan.requisitosPermanenciaGraduacion);
  reporte.elementos(deTipo('general'), { separarPrimero: Boolean(detalle.plan.requisitosPermanenciaGraduacion?.trim()) });
  const apartados = [
    ['ALTERNATIVAS QUE TENDRÁ EL ESTUDIANTE QUE NO ALCANCE EL CUM MÍNIMO PARA GRADUARSE', deTipo('cum')],
    ['REQUISITOS DE GRADUACIÓN', deTipo('graduacion')],
  ] as const;
  let numero = 0;
  for (const [titulo, elementos] of apartados) {
    if (elementos.length === 0) continue;
    numero += 1;
    reporte.subtitulo(`13.${numero}-`, titulo, { antes: LINEA, sangria: 36, sangriaIndice: 60, despues: 16, enRenglon: true });
    reporte.elementos(elementos);
  }
  reporte.cerrarSeccion();
}

function agregarTematicas(reporte: Constructor, detalle: PlanDetalleApi, asignaturas: Asignatura[]) {
  const nombres = new Map(asignaturas.map((item) => [item.idAsignatura, item]));
  reporte.abrirSeccion('tematica-ley');
  reporte.titulo('14.', 'ABORDAJE DE TEMÁTICA DE LEY PARA UNA FORMACIÓN INTEGRAL DEL PROFESIONAL', {
    sangria: 27, primerRenglon: -27, antes: 2 * LINEA, separacion: 27, sangriaIndice: 36,
  });
  reporte.parrafo({ texto: 'Cuadro Control de Contenidos Programáticos Transversales', linea: LINEA_COMPACTA, ajustarLetras: true, ...FUERTE }, { junto: true });
  reporte.parrafo({ texto: 'En cumplimiento del Artículo 11 del Reglamento General de la LES y otras leyes', linea: LINEA_COMPACTA, ajustarLetras: true, sinCorte: true, ...FUERTE }, { junto: true });
  reporte.tabla({
    bordes: [42.2, 69, 212.1, 345.3, 478.4, 584],
    cabecera: {
      altos: [62.6],
      celdas: [
        'Nº', 'Temática', 'Legislación', 'Asignatura/s que aborda/n temática en el plan de estudio', 'Otras estrategias de abordaje',
      ].map((texto, columna) => cabecera([columna, columna], [0, 0], texto)),
    },
    filas: (detalle.tematicasLey ?? []).map((item, indice) => ({
      celdas: [
        celda(0, String(indice + 1), CENTRO), celda(1, reporte.citar(item.nombre), CENTRO),
        celda(2, reporte.citar(item.legislacion), { cursiva: true }, { alCentro: false }),
        celda(3, item.asignaturas.flatMap((id) => nombres.get(id) ?? [])
          .sort((a, b) => a.numeroOrden - b.numeroOrden).map((otra) => otra.nombreAsignatura).join('\n'), {}, { alCentro: false }),
        celda(4, reporte.citar(item.estrategias), {}, { alCentro: false }),
      ],
    })),
    antes: 16, partirFilas: true,
  });
  reporte.cerrarSeccion();
}

function agregarProgramas(reporte: Constructor, asignaturas: Asignatura[]) {
  reporte.salto();
  reporte.titulo('15.', 'PROGRAMAS DE CADA ASIGNATURA', { separacion: 27, sangriaIndice: 36 });
  asignaturas.forEach((item, indice) => {
    if (indice > 0) reporte.salto();
    const ancla = `asignatura-${item.idAsignatura}`;
    reporte.indice.push({ numero: '', texto: item.nombreAsignatura, sangria: 24, sangriaTexto: 24, ancla });
    const programa: DatosPrograma = { ...item, numeroOrden: String(item.numeroOrden), ciclo: romano(item.numeroCiclo) };
    agregarPrograma(reporte, programa, ancla);
  });
}

function agregarActividades(reporte: Constructor, detalle: PlanDetalleApi) {
  const actividades = [...new Set((detalle.actividades ?? []).map((item) => item.idArea))]
    .flatMap((idArea, area) => (detalle.actividades ?? []).filter((item) => item.idArea === idArea)
      .map((item, indice) => ({ ...item, numero: `${area + 1}.${indice + 1}`, area: area + 1 })));
  reporte.abrirSeccion('programacion-actividades');
  reporte.salto();
  reporte.titulo('', 'PROGRAMACIÓN DE ACTIVIDADES', { despues: 16 });
  numerarUltimo(reporte, '16.');
  const izquierda: EstiloParrafo = { alineacion: 'left' };
  const normal: EstiloParrafo = { negrita: false };
  reporte.tabla({
    bordes: [31.2, 57.2, 155.1, 255.3, 320.1, 394.3, 500, 595.2],
    cabecera: {
      altos: [63.3, 40.8],
      celdas: [
        cabecera([0, 0], [0, 1], 'Nº'), cabecera([1, 1], [0, 1], 'Nombre del área'),
        cabecera([2, 2], [0, 1], 'Número y nombre\nde la\nactividad'), cabecera([3, 4], [0, 0], 'Fechas de cumplimiento'),
        cabecera([3, 3], [1, 1], 'Inicia', normal, CLARO), cabecera([4, 4], [1, 1], 'Finalización', normal, CLARO),
        cabecera([5, 5], [0, 1], 'Persona o Unidad responsable de su implementación'), cabecera([6, 6], [0, 1], 'Observación'),
      ],
    },
    filas: actividades.map((item) => ({
      celdas: [
        celda(2, `${item.numero} ${reporte.citar(item.nombreActividad)}`),
        celda(3, nombrarMes(item.fechaInicio), izquierda), celda(4, nombrarMes(item.fechaFin), izquierda),
        celda(5, reporte.citar(item.responsableImplementacion)), celda(6, reporte.citar(item.observacion)),
      ],
    })),
    grupos: [
      ...agrupar(actividades, (item) => item.idArea, (item) => celda(0, String(item.area), izquierda, { fondo: CLARO })),
      ...agrupar(actividades, (item) => item.idArea, (item) => celda(1, reporte.citar(item.nombreArea))),
    ],
    partirFilas: true,
  });
  reporte.cerrarSeccion();
}

/** Los dos últimos títulos llevan el número escrito junto al texto. */
function numerarUltimo(reporte: Constructor, numero: string) {
  const entrada = reporte.indice[reporte.indice.length - 1];
  entrada.texto = `${numero} ${entrada.texto}`;
  entrada.sangriaTexto = 0;
  const bloque = reporte.bloques[reporte.bloques.length - 1];
  if (bloque.tipo === 'texto') bloque.parrafo.texto = `${numero} ${bloque.parrafo.texto}`;
}

function agregarCongruencia(reporte: Constructor, detalle: PlanDetalleApi) {
  const filas = (detalle.objetivosCarrera ?? [])
    .filter((objetivo) => objetivo.tipo === 'especifico')
    .flatMap((objetivo) => objetivo.matricesCongruencia.map((matriz) => ({ objetivo: objetivo.descripcionObjetivo, matriz })));
  reporte.abrirSeccion('matriz-congruencia');
  reporte.salto(true);
  reporte.titulo('', 'ANEXOS');
  numerarUltimo(reporte, '17.');
  const ancla = 'matriz-congruencia';
  reporte.indice.push({ numero: '', texto: 'Matriz de congruencia', sangria: 24, sangriaTexto: 24, ancla });
  reporte.parrafo({ texto: 'Matriz de congruencia', ...FUERTE }, { junto: true, ancla });
  const sencillo: EstiloParrafo = { linea: LINEA_SENCILLA };
  const arriba = { alCentro: false };
  reporte.tabla({
    bordes: [27, 81.2, 322.5, 558.5, 765.2],
    cabecera: {
      altos: [83.4],
      celdas: [
        cabecera([0, 0], [0, 0], 'Nº'),
        cabecera([1, 1], [0, 0], 'Competencias/objetivos/necesidades sociales o laborales identificados en el diagnóstico o consulta', sencillo),
        cabecera([2, 2], [0, 0], 'Competencias/objetivos del plan de estudio'),
        cabecera([3, 3], [0, 0], 'Asignaturas o módulos de la Malla Curricular que se relacionan con competencias/objetivos del plan de estudio'),
      ],
    },
    filas: filas.map(({ objetivo, matriz }, indice) => ({
      celdas: [
        celda(0, `${indice + 1}.`, CENTRO, arriba), celda(1, reporte.citar(matriz.competenciaDiagnostico), {}, arriba),
        celda(2, objetivo, {}, arriba),
        celda(3, matriz.asignaturas.map((item) => item.nombreAsignatura).join('\n'), {}, arriba),
      ],
    })),
    antes: 15.8, partirFilas: true,
  });
  reporte.cerrarSeccion();
}
