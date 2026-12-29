import { managerUrl } from './managerUrl';

/**
 * URLs de las otras apps del ecosistema. Public es la puerta de entrada y manda a la gente
 * a cada una, así que viven acá en un solo lugar. Se pueden pisar por entorno; si no, se usa
 * el dominio de producción.
 */
const limpiar = (url: string) => url.replace(/\/+$/, '');

export const DT_URL = limpiar(process.env.REACT_APP_DT_URL || 'https://dt.overtimedodgeball.com');
export const ORGANIZACIONES_URL = limpiar(process.env.REACT_APP_ORGANIZACIONES_URL || 'https://organizaciones.overtimedodgeball.com');
export const PARTIDO_URL = limpiar(process.env.REACT_APP_PARTIDO_URL || 'https://partido.overtimedodgeball.com');

/**
 * La cuenta se crea siempre en Public, también para las demás apps: ellas mandan a
 * `/register?app=<clave>` y al terminar se vuelve a su login. Es una lista cerrada para que el
 * parámetro no pueda llevar a otro sitio.
 */
// `compartida`: la app ya toma la sesión abierta acá (sesionCompartida.ts), no hace falta su login.
const APPS_REGISTRO: Record<string, { nombre: string; url: string; compartida?: boolean }> = {
  manager: { nombre: 'Overtime Manager', url: managerUrl(''), compartida: true },
  organizaciones: { nombre: 'Overtime Organizaciones', url: ORGANIZACIONES_URL, compartida: true },
  partido: { nombre: 'Overtime Partido', url: PARTIDO_URL, compartida: true },
};

/**
 * Ruta de la propia app recibida por parámetro (`redirect`, `volver`), o null si no lo es. Rechaza
 * `//otro.sitio` y `/\\otro.sitio`, que el navegador toma como otro dominio.
 */
export const rutaInterna = (ruta: string | null): string | null =>
  ruta && /^\/(?![/\\])[\w\-./?=&%]*$/.test(ruta) ? ruta : null;

export const appDeRegistro = (clave: string | null) =>
  clave && Object.prototype.hasOwnProperty.call(APPS_REGISTRO, clave) ? APPS_REGISTRO[clave] : null;
