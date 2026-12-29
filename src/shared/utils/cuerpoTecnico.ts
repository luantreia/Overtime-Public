/** Lo mínimo que comparten un contrato (JugadorEquipo) y una inscripción (JugadorTemporada). */
interface ConRol {
  rol?: string;
}

export const esEntrenador = (item: ConRol): boolean => item.rol === 'entrenador';

/**
 * ¿Esta persona está en el equipo sólo como cuerpo técnico? Quien además tiene un contrato de
 * jugador sigue contando como jugador: separarlo lo sacaría del plantel que integra.
 */
export const esSoloCuerpoTecnico = (contratos: ConRol[]): boolean =>
  contratos.length > 0 && contratos.every(esEntrenador);
