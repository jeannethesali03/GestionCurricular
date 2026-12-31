export const formatearFecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-SV', { day: '2-digit', month: '2-digit', year: 'numeric' });

export const formatearHora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' });
