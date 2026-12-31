/** Minúsculas y sin tildes, para que "ingenieria" encuentre "Ingeniería". */
export const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
