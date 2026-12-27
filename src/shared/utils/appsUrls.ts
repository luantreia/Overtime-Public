/**
 * URLs de las otras apps del ecosistema. Public es la puerta de entrada y manda a la gente
 * a cada una, así que viven acá en un solo lugar. Se pueden pisar por entorno; si no, se usa
 * el dominio de producción.
 */
const limpiar = (url: string) => url.replace(/\/+$/, '');

export const DT_URL = limpiar(process.env.REACT_APP_DT_URL || 'https://dt.overtimedodgeball.com');
export const ORGANIZACIONES_URL = limpiar(process.env.REACT_APP_ORGANIZACIONES_URL || 'https://organizaciones.overtimedodgeball.com');
export const PARTIDO_URL = limpiar(process.env.REACT_APP_PARTIDO_URL || 'https://partido.overtimedodgeball.com');
