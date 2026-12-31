// Un .docx es un archivo ZIP. El navegador ya sabe comprimir: aquí solo se arma el contenedor.

const TABLA_CRC = Uint32Array.from({ length: 256 }, (_, indice) => {
  let valor = indice;
  for (let bit = 0; bit < 8; bit += 1) valor = valor & 1 ? 0xedb88320 ^ (valor >>> 1) : valor >>> 1;
  return valor >>> 0;
});

function crc32(datos: Uint8Array): number {
  let valor = 0xffffffff;
  for (const byte of datos) valor = TABLA_CRC[(valor ^ byte) & 0xff] ^ (valor >>> 8);
  return (valor ^ 0xffffffff) >>> 0;
}

async function comprimir(datos: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const flujo = new Blob([datos]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

/** Fecha y hora en el formato de MS-DOS que usa ZIP. */
function fechaDos(fecha: Date): [number, number] {
  return [
    (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | (fecha.getSeconds() >> 1),
    ((fecha.getFullYear() - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate(),
  ];
}

export async function crearZip(
  archivos: { ruta: string; datos: string | Uint8Array<ArrayBuffer> }[], tipo: string, fecha: Date,
): Promise<Blob> {
  const codificador = new TextEncoder();
  const [hora, dia] = fechaDos(fecha);
  const partes: Uint8Array<ArrayBuffer>[] = [];
  const directorio: Uint8Array<ArrayBuffer>[] = [];
  let posicion = 0;

  for (const archivo of archivos) {
    const original = typeof archivo.datos === 'string' ? codificador.encode(archivo.datos) : archivo.datos;
    const comprimido = await comprimir(original);
    const ruta = codificador.encode(archivo.ruta);
    // Campos comunes a la cabecera del archivo y a su entrada en el directorio.
    const campos = (vista: DataView, inicio: number) => {
      vista.setUint16(inicio, 20, true);
      vista.setUint16(inicio + 2, 0x0800, true);
      vista.setUint16(inicio + 4, 8, true);
      vista.setUint16(inicio + 6, hora, true);
      vista.setUint16(inicio + 8, dia, true);
      vista.setUint32(inicio + 10, crc32(original), true);
      vista.setUint32(inicio + 14, comprimido.length, true);
      vista.setUint32(inicio + 18, original.length, true);
      vista.setUint16(inicio + 22, ruta.length, true);
    };
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    campos(local, 4);
    partes.push(new Uint8Array(local.buffer), ruta, comprimido);

    const entrada = new DataView(new ArrayBuffer(46));
    entrada.setUint32(0, 0x02014b50, true);
    entrada.setUint16(4, 20, true);
    campos(entrada, 6);
    entrada.setUint32(42, posicion, true);
    directorio.push(new Uint8Array(entrada.buffer), ruta);
    posicion += 30 + ruta.length + comprimido.length;
  }

  const cierre = new DataView(new ArrayBuffer(22));
  cierre.setUint32(0, 0x06054b50, true);
  cierre.setUint16(8, archivos.length, true);
  cierre.setUint16(10, archivos.length, true);
  cierre.setUint32(12, directorio.reduce((total, parte) => total + parte.length, 0), true);
  cierre.setUint32(16, posicion, true);
  return new Blob([...partes, ...directorio, new Uint8Array(cierre.buffer)], { type: tipo });
}
