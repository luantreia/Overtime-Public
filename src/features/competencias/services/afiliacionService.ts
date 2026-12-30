import { fetchWithAuth } from '../../../utils/apiClient';

export interface FichaAfiliacion { _id: string; nombre: string; imagen: string | null }
/** `via`: a través de qué organización llega; null si es directa. */
export type Afiliado = FichaAfiliacion & { via: string | null };
export interface AfiliacionesOrganizacion { afiliadoA: FichaAfiliacion[]; equipos: Afiliado[]; organizaciones: Afiliado[] }

export const AfiliacionService = {
  deOrganizacion: (id: string) => fetchWithAuth<AfiliacionesOrganizacion>(`/afiliaciones?organizacion=${id}`),
  deEquipo: async (id: string) => (await fetchWithAuth<{ afiliadoA: FichaAfiliacion[] }>(`/afiliaciones?equipo=${id}`)).afiliadoA,
};
