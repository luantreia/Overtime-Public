import { fetchWithAuth } from '../../utils/apiClient';

export interface NumerosVideo {
  vistas: number;
  meGusta: number;
}

const CLAVE_NAVEGADOR = 'tv-navegador';
let navegador: string | null = null;

/** Id al azar de este navegador: para contar personas y no pestañas. No identifica a nadie. */
export const idNavegador = (): string => {
  if (navegador) return navegador;
  try {
    navegador = localStorage.getItem(CLAVE_NAVEGADOR);
  } catch {
    /* sin almacenamiento: vale hasta recargar */
  }
  if (!navegador || !/^[\w-]{16,64}$/.test(navegador)) {
    navegador = window.crypto?.randomUUID?.() ?? Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10).padEnd(8, '0')).join('');
    try {
      localStorage.setItem(CLAVE_NAVEGADOR, navegador);
    } catch {
      /* idem */
    }
  }
  return navegador;
};

/** Sólo trae los videos que tienen algo; los demás están en cero. */
export const leerNumeros = () => fetchWithAuth<Record<string, NumerosVideo>>('/tv/estadisticas');

export const leerMeGusta = () => fetchWithAuth<string[]>('/tv/me-gusta');

export const sumarReproduccion = (id: string) =>
  fetchWithAuth<{ contada: boolean }>(`/tv/videos/${id}/vistas`, { method: 'POST', body: { navegador: idNavegador() } });

export const marcarMeGusta = (id: string, gusta: boolean) =>
  fetchWithAuth<{ gusta: boolean; meGusta: number }>(`/tv/videos/${id}/me-gusta`, { method: gusta ? 'PUT' : 'DELETE' });
