import { fetchWithAuth } from '../../../utils/apiClient';

export interface SedeParaIr { _id: string; nombre: string; direccion?: string; coordenadas?: { lat?: number; lng?: number } }
/** Una actividad en una fecha concreta. */
export interface ActividadParaIr {
  id: string;
  nombre: string;
  /** `YYYY-MM-DD` */
  dia: string;
  horaInicio: string;
  horaFin: string;
  inicio: string;
  fin: string;
  descripcion: string;
  organiza: string;
  sede: SedeParaIr | null;
  ubicacion: string;
}

export const getActividadParaIr = (id: string, dia: string) =>
  fetchWithAuth<ActividadParaIr>(`/pedidos-jugar/actividad/${encodeURIComponent(id)}${dia ? `?dia=${encodeURIComponent(dia)}` : ''}`, { useAuth: false });

/** "lunes 11 de enero" */
export const diaLargo = (dia: string) =>
  new Date(`${dia}T00:00:00Z`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(',', '');

export const enlaceIr = (id: string, dia?: string) => `/quiero-jugar?actividad=${id}${dia ? `&dia=${dia}` : ''}`;

export const enlaceMapa = (sede?: SedeParaIr | null): string | null => {
  const { lat, lng } = sede?.coordenadas ?? {};
  const lugar = typeof lat === 'number' && typeof lng === 'number' ? `${lat},${lng}` : sede?.direccion && `${sede.nombre}, ${sede.direccion}`;
  return lugar ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lugar)}` : null;
};

const lugarDe = (a: ActividadParaIr) => [a.sede?.nombre, a.sede?.direccion].filter(Boolean).join(', ') || a.ubicacion;

export const enlaceAgendar = (a: ActividadParaIr) => {
  const momento = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE', text: `Dodgeball: ${a.nombre}`, dates: `${momento(a.inicio)}/${momento(a.fin)}`, location: lugarDe(a),
  })}`;
};

/** `de=amigo`: así se sabe que el próximo llegó invitado. */
export const enlaceInvitar = (a: ActividadParaIr, origen = window.location.origin) => {
  const lugar = a.sede?.nombre || a.ubicacion;
  return `https://wa.me/?text=${encodeURIComponent(
    `El ${diaLargo(a.dia)} a las ${a.horaInicio} voy a jugar al dodgeball${lugar ? ` en ${lugar}` : ''}. ¿Venís? No hace falta saber jugar: ${origen}${enlaceIr(a.id, a.dia)}&de=amigo`,
  )}`;
};
