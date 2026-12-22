/**
 * Código de soporte de un error de la API: el que authFetch agrega al mensaje como
 * "(código: 1a2b3c4d)". Devuelve " (código: …)" con espacio inicial, o "" si no hay.
 */
export const codigoSoporteDe = (error: unknown): string => {
  const texto = error instanceof Error ? error.message : '';
  const coincidencia = texto.match(/\(código: [0-9a-f]{8}\)/);
  return coincidencia ? ` ${coincidencia[0]}` : '';
};
