import { useSyncExternalStore } from 'react';

/** Misma clave que lee public/index.html, que es quien carga Analytics y Clarity. */
const CLAVE = 'overtime_medicion';
export type Decision = 'si' | 'no' | null;

/** La define public/index.html sólo donde se mide: en localhost o entrando por un enlace con clave no existe. */
const iniciar = () => (window as unknown as { iniciarMedicion?: () => void }).iniciarMedicion;
export const hayMedicion = (): boolean => Boolean(iniciar());

let enMemoria: Decision = null; // navegador sin localStorage: vale hasta cerrar la página
const oyentes = new Set<() => void>();

export const leerDecision = (): Decision => {
  try {
    const guardada = localStorage.getItem(CLAVE);
    return guardada === 'si' || guardada === 'no' ? guardada : enMemoria;
  } catch {
    return enMemoria;
  }
};

const borrarCookies = () => {
  const dominio = window.location.hostname.replace(/^www\./, '');
  document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter((n) => /^(_ga|_gid|_clck|_clsk)/.test(n)).forEach((nombre) => {
    ['', `; domain=.${dominio}`].forEach((d) => { document.cookie = `${nombre}=; max-age=0; path=/${d}`; });
  });
};

export const decidir = (decision: 'si' | 'no'): void => {
  const antes = leerDecision();
  try { localStorage.setItem(CLAVE, decision); } catch { enMemoria = decision; }
  if (decision === 'si') iniciar()?.();
  oyentes.forEach((avisar) => avisar());
  if (decision === 'no') {
    borrarCookies();
    // Lo ya cargado sigue midiendo hasta recargar.
    if (antes === 'si') window.location.reload();
  }
};

const suscribir = (avisar: () => void) => {
  oyentes.add(avisar);
  return () => { oyentes.delete(avisar); };
};
export const useDecision = (): Decision => useSyncExternalStore(suscribir, leerDecision);
