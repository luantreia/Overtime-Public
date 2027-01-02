import { fetchWithAuth } from '../../../utils/apiClient';

export interface FichaAfiliacion { _id: string; nombre: string; imagen: string | null }
/** `via`: a través de qué organización llega; null si es directa. */
export type Afiliado = FichaAfiliacion & { via: string | null };
export interface AfiliacionesOrganizacion { afiliadoA: FichaAfiliacion[]; equipos: Afiliado[]; organizaciones: Afiliado[] }

/** `de`: de qué afiliado viene; null si es de la propia organización. */
interface ActividadDeAgenda {
  _id: string;
  nombre: string;
  tipo: string;
  sede?: { _id: string; nombre: string; direccion?: string; coordenadas?: { lat?: number; lng?: number } } | null;
  ubicacion?: string;
  descripcion?: string;
  abiertoA?: string;
  de: string | null;
}
export type ActividadSemanal = ActividadDeAgenda & { diaSemana: string; horaInicio: string; horaFin: string };
export type EventoAgenda = ActividadDeAgenda & { fechaInicio: string; fechaFin: string };
export interface AgendaOrganizacion { semanales: ActividadSemanal[]; eventos: EventoAgenda[]; sedes: { _id: string; de: string | null }[] }

export const AfiliacionService = {
  agenda: (id: string) => fetchWithAuth<AgendaOrganizacion>(`/afiliaciones/agenda?organizacion=${id}`),
  deOrganizacion: (id: string) => fetchWithAuth<AfiliacionesOrganizacion>(`/afiliaciones?organizacion=${id}`),
  deEquipo: async (id: string) => (await fetchWithAuth<{ afiliadoA: FichaAfiliacion[] }>(`/afiliaciones?equipo=${id}`)).afiliadoA,
};
