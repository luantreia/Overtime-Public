import { fetchWithAuth } from '../../../utils/apiClient';
import type { JugadorGenero } from '../../../shared/types/modelos.generado';
import type { Partido } from '../../partidos/services/partidoService';

export interface Jugador {
  _id?: string;
  id?: string;
  nombre: string;
  tag?: string;
  alias?: string;
  genero?: JugadorGenero;
  foto?: string;
  nacionalidad?: string;
  creadoPor?: string;
  administradores?: string[];
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface HistoryPage {
  items: any[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

/** La ficha de la cuenta, o el pedido que está esperando respuesta. */
export type MiReclamo = {
  ficha: { _id: string; nombre: string } | null;
  pendiente: { jugadorId: string; nombre: string; faltaConfirmarEmail: boolean } | null;
};

/** Lo que hizo como árbitro o en la mesa, sólo en partidos terminados. */
export type ArbitrajeJugador = {
  /** Partidos con un puesto de árbitro; planillero y cronometrista no cuentan acá. */
  dirigidos: number;
  puestos: { rol: string; puesto: string; cantidad: number }[];
  partidos: { partido: Partido; puestos: string[] }[];
};

/** Un período en el cuerpo técnico de un equipo. Los partidos son los del equipo en ese período. */
export type EtapaStaffJugador = {
  equipo: { _id: string; nombre: string; escudo?: string };
  rol: string;
  cargo: string;
  desde: string;
  /** null: sigue en el cargo. */
  hasta: string | null;
  partidos: number;
  ganados: number;
  empatados: number;
  perdidos: number;
};

export class JugadorService {
  private static readonly API_ENDPOINT = '/jugadores';

  static async getAll(filters?: Record<string, any>): Promise<{ items: Jugador[] }> {
    const queryParams = new URLSearchParams();
    // For "getAll" in a public exploration context, we use a high limit 
    // to allow client-side sorting/filtering of the full directory
    queryParams.append('limit', '1000'); 
    
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          queryParams.append(key, String(value));
        }
      });
    }

    const url = queryParams.toString() ? `${this.API_ENDPOINT}?${queryParams}` : this.API_ENDPOINT;
    return fetchWithAuth<{ items: Jugador[] }>(url);
  }

  static async getPaginated(options?: { page?: number; limit?: number; filters?: Record<string, any> }): Promise<{ items: Jugador[]; page: number; limit: number; total: number }> {
    const queryParams = new URLSearchParams();
    const page = options?.page ?? 1;
    const limit = options?.limit ?? 20;
    queryParams.append('page', String(page));
    queryParams.append('limit', String(limit));

    const filters = options?.filters;
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          queryParams.append(key, String(value));
        }
      });
    }

    const url = `${this.API_ENDPOINT}?${queryParams.toString()}`;
    return fetchWithAuth<{ items: Jugador[]; page: number; limit: number; total: number }>(url);
  }

  static async getById(id: string): Promise<Jugador> {
    return fetchWithAuth<Jugador>(`${this.API_ENDPOINT}/${id}`);
  }

  static async getRadarStats(id: string, filters?: { modalidad?: string; categoria?: string }): Promise<any> {
    const params = new URLSearchParams();
    if (filters?.modalidad) params.append('modalidad', filters.modalidad);
    if (filters?.categoria) params.append('categoria', filters.categoria);
    
    const url = params.toString() ? `${this.API_ENDPOINT}/${id}/radar?${params}` : `${this.API_ENDPOINT}/${id}/radar`;
    return fetchWithAuth<any>(url);
  }

  static async getHistory(id: string, filters?: { modalidad?: string; categoria?: string }): Promise<any[]> {
    const params = new URLSearchParams();
    if (filters?.modalidad) params.append('modalidad', filters.modalidad);
    if (filters?.categoria) params.append('categoria', filters.categoria);
    
    const url = params.toString() ? `${this.API_ENDPOINT}/${id}/history?${params}` : `${this.API_ENDPOINT}/${id}/history`;
    return fetchWithAuth<any[]>(url);
  }

  /**
   * Historial paginado. El backend responde el array plano de siempre si no se manda page/limit,
   * así que el paginado es opt-in: mandarlos es lo que cambia la respuesta a este shape.
   */
  static async getHistoryPage(
    id: string,
    params: { page: number; limit?: number; modalidad?: string; categoria?: string }
  ): Promise<HistoryPage> {
    const qs = new URLSearchParams();
    qs.append('page', String(params.page));
    qs.append('limit', String(params.limit ?? 20));
    if (params.modalidad) qs.append('modalidad', params.modalidad);
    if (params.categoria) qs.append('categoria', params.categoria);

    return fetchWithAuth<HistoryPage>(`${this.API_ENDPOINT}/${id}/history?${qs}`);
  }

  static async getArbitraje(id: string): Promise<ArbitrajeJugador> {
    return fetchWithAuth<ArbitrajeJugador>(`${this.API_ENDPOINT}/${id}/arbitraje`);
  }

  static async getTrayectoriaStaff(id: string): Promise<EtapaStaffJugador[]> {
    return fetchWithAuth<EtapaStaffJugador[]>(`${this.API_ENDPOINT}/${id}/trayectoria-staff`);
  }

  static async getCompetencias(id: string): Promise<any[]> {
    return fetchWithAuth<any[]>(`${this.API_ENDPOINT}/${id}/competencias`);
  }

  static async getEquipos(id: string): Promise<any[]> {
    return fetchWithAuth<any[]>(`/jugador-equipo?jugador=${id}`, { useAuth: false });
  }

  static async create(data: Omit<Jugador, '_id' | 'id' | 'createdAt' | 'updatedAt'>): Promise<Jugador> {
    return fetchWithAuth<Jugador>(`${this.API_ENDPOINT}`, {
      method: 'POST',
      body: data as unknown as Record<string, unknown>,
    });
  }

  static async update(id: string, data: Partial<Jugador>): Promise<Jugador> {
    return fetchWithAuth<Jugador>(`${this.API_ENDPOINT}/${id}`, {
      method: 'PUT',
      body: data as unknown as Record<string, unknown>,
    });
  }

  static async delete(id: string): Promise<void> {
    return fetchWithAuth<void>(`${this.API_ENDPOINT}/${id}`, {
      method: 'DELETE',
    });
  }

  /** `vinculado`: la ficha estaba libre y ya es suya. Si no, quedó un pedido. */
  static async claim(id: string): Promise<{ vinculado?: boolean; faltaConfirmarEmail?: boolean }> {
    return fetchWithAuth(`${this.API_ENDPOINT}/${id}/claim`, {
      method: 'POST'
    });
  }

  static async getMiReclamo(): Promise<MiReclamo> {
    return fetchWithAuth<MiReclamo>(`${this.API_ENDPOINT}/me/reclamo`);
  }

  static async getIdsByEquipo(equipoId: string): Promise<string[]> {
    const relaciones = await fetchWithAuth<any[]>(`/jugador-equipo?equipo=${equipoId}`, { useAuth: false });
    return relaciones
      .filter((r) => r.estado === 'aceptado' && r.jugador)
      .map((r) => (typeof r.jugador === 'string' ? r.jugador : r.jugador._id));
  }

  static async getMyProfile(): Promise<Jugador | null> {
    try {
      return await fetchWithAuth<Jugador>(`${this.API_ENDPOINT}/me/profile`);
    } catch {
      return null;
    }
  }
}
