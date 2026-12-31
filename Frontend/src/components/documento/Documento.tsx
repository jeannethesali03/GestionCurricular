import React from 'react';

export const Seccion: React.FC<{ numero: number; titulo: string; children: React.ReactNode }> = ({
  numero, titulo, children,
}) => (
  <section className="space-y-3">
    <h3 className="text-base font-bold text-[#050758] border-b border-gray-200 pb-2">
      {numero}. {titulo}
    </h3>
    {children}
  </section>
);

// Conserva los saltos de línea y espacios tal como los escribió el usuario.
export const Texto: React.FC<{ valor?: string | null }> = ({ valor }) => (
  valor?.trim()
    ? <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap break-words">{valor}</p>
    : <p className="text-sm text-gray-400 italic">Sin información registrada.</p>
);

export const Lista: React.FC<{ textos: string[] }> = ({ textos }) => (
  textos.length === 0 ? <Texto /> : (
    <ol className="list-decimal pl-5 space-y-2 text-sm text-gray-800 leading-relaxed">
      {textos.map((texto, indice) => (
        <li key={indice} className="whitespace-pre-wrap break-words">{texto}</li>
      ))}
    </ol>
  )
);

export const Subtitulo: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h4 className="text-sm font-bold text-gray-900">{children}</h4>
);

export const Datos: React.FC<{ datos: [string, string][] }> = ({ datos }) => (
  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
    {datos.map(([etiqueta, valor]) => (
      <div key={etiqueta} className="flex justify-between gap-4 py-2 border-b border-gray-100 text-sm">
        <dt className="text-gray-500 shrink-0">{etiqueta}</dt>
        <dd className="font-medium text-gray-900 text-right break-words min-w-0">{valor}</dd>
      </div>
    ))}
  </dl>
);

export const Tabla: React.FC<{ encabezados: string[]; filas: string[][] }> = ({ encabezados, filas }) => (
  filas.length === 0 ? <Texto /> : (
    <table className="w-full text-left text-sm border-collapse">
      <thead>
        <tr>
          {encabezados.map((encabezado) => (
            <th key={encabezado} className="border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-bold text-gray-700">
              {encabezado}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filas.map((fila, indice) => (
          <tr key={indice}>
            {fila.map((celda, columna) => (
              <td key={columna} className="border border-gray-200 px-3 py-2 align-top text-gray-800 whitespace-pre-wrap break-words">
                {celda || '—'}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
);
