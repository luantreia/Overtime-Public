/**
 * La Plaza y las Competencias LoD viven en Overtime Manager (la app con sesión del jugador).
 * Public sólo enlaza hacia allá.
 */
const BASE = (process.env.REACT_APP_MANAGER_URL || 'https://overtime-manager.vercel.app').replace(/\/$/, '');

export const managerUrl = (ruta: string): string => `${BASE}${ruta}`;
