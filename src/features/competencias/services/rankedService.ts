import { fetchWithAuth } from '../../../utils/apiClient';
import type { Temporada } from './temporadaService';

/** El cuarto de hoy en hora argentina (UTC-3), igual que lo calcula el backend. */
export const temporadaEnCurso = () => {
  const hoy = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return `${hoy.getUTCFullYear()}-Q${Math.floor(hoy.getUTCMonth() / 3) + 1}`;
};

/** "Temporada 3 · Q3 2026 (finalizada)". Los ids de cuarto ('2026-Q3') se ordenan como texto. */
export const etiquetaTemporada = ({ _id, nombre }: Pick<Temporada, '_id' | 'nombre'>) =>
  `${nombre} (${_id < temporadaEnCurso() ? 'finalizada' : 'en curso'})`;

/** Un cuarto del ranking. `conDatos`: ya tiene tabla; el que recién empieza puede no tenerla. */
export type TemporadaRanking = Temporada & { conDatos?: boolean };

export interface LeaderboardItem {
  playerId: string;
  playerName?: string; // Assuming the API might return this or we need to fetch it
  rating: number;
  matchesPlayed: number;
  wins?: number;
  losses?: number;
  draws?: number;
  lastDelta?: number;
}

export interface LeaderboardResponse {
  ok: boolean;
  items: LeaderboardItem[];
}

export interface PlayerRankedDetail {
  ok: boolean;
  rating: any;
  history: any[];
  synergy?: {
    id: string;
    name: string;
    matches: number;
    wins: number;
    losses?: number;
    draws?: number;
    winrate: number;
    matchIds: string[];
  }[];
  rivalry?: {
    id: string;
    name: string;
    matches: number;
    wins: number;
    losses?: number;
    draws?: number;
    winrate: number;
    matchIds: string[];
  }[];
}

export interface SynergyPair {
  playerA: { id: string; nombre: string; foto?: string };
  playerB: { id: string; nombre: string; foto?: string };
  gamesTogether: number;
  wins: number;
  draws: number;
  losses: number;
  winrate: number;
}

export class RankedService {
  private static readonly BASE = '/ranked';

  static async getLeaderboard(params: { 
    modalidad: string; 
    categoria: string; 
    competition?: string; 
    season?: string; 
    minMatches?: number; 
    limit?: number 
  }): Promise<LeaderboardResponse> {
    const sp = new URLSearchParams({
      modalidad: params.modalidad,
      categoria: params.categoria,
      minMatches: String(params.minMatches ?? 0),
      limit: String(params.limit ?? 50),
    });
    if (params.competition && params.competition !== 'null') sp.set('competition', params.competition);
    // Permitir temporada "0" (global histórica del backend) aunque sea falsy
    if (params.season !== undefined && params.season !== null && params.season !== 'null' && params.season !== 'global') {
      sp.set('season', String(params.season));
    }
    
    return fetchWithAuth<LeaderboardResponse>(`${this.BASE}/leaderboard?${sp.toString()}`);
  }

  /**
   * Temporadas del ranking: los cuartos del año, iguales para todas las competencias ranked. De la
   * más vieja a la más nueva. El _id ('2027-Q1') se usa como `season` y como `temporadaId`.
   * `deTabla` dice de qué modalidad y categoría se mira si hay datos.
   */
  static async getTemporadas(competition?: string, deTabla: { modalidad?: string; categoria?: string } = {}): Promise<TemporadaRanking[]> {
    const sp = new URLSearchParams({ ...(competition ? { competition } : {}), ...deTabla }).toString();
    const res = await fetchWithAuth<{ items: TemporadaRanking[] }>(`${this.BASE}/periods${sp ? `?${sp}` : ''}`);
    return res.items;
  }

  static async getPlayerDetail(playerId: string, params: { 
    modalidad: string; 
    categoria: string; 
    competition?: string; 
    season?: string 
  }): Promise<PlayerRankedDetail> {
    const sp = new URLSearchParams({
      modalidad: params.modalidad,
      categoria: params.categoria,
    });
    if (params.competition && params.competition !== 'null') sp.set('competition', params.competition);
    if (params.season !== undefined && params.season !== null && params.season !== 'null' && params.season !== 'global') {
      sp.set('season', String(params.season));
    }
    
    return fetchWithAuth<PlayerRankedDetail>(`${this.BASE}/players/${playerId}/detail?${sp.toString()}`);
  }

  static async getRankContext(playerId: string, params: { 
    modalidad: string; 
    categoria: string; 
    competition?: string; 
    season?: string 
  }): Promise<{ ok: boolean; rank: number | null; context: any[] }> {
    const sp = new URLSearchParams({
      modalidad: params.modalidad,
      categoria: params.categoria,
    });
    if (params.competition && params.competition !== 'null') sp.set('competition', params.competition);
    if (params.season !== undefined && params.season !== null && params.season !== 'null' && params.season !== 'global') {
      sp.set('season', String(params.season));
    }
    
    return fetchWithAuth<{ ok: boolean; rank: number | null; context: any[] }>(`${this.BASE}/players/${playerId}/rank-context?${sp.toString()}`);
  }

  static async getSynergy(params: {
    modalidad: string;
    categoria: string;
    competition?: string;
    season?: string;
    minGames?: number;
    limit?: number;
  }): Promise<{ ok: boolean; items: SynergyPair[] }> {
    const sp = new URLSearchParams({
      modalidad: params.modalidad,
      categoria: params.categoria,
      minGames: String(params.minGames ?? 15),
      limit: String(params.limit ?? 10),
    });
    if (params.competition && params.competition !== 'null') sp.set('competition', params.competition);
    if (params.season !== undefined && params.season !== null && params.season !== 'null' && params.season !== 'global') {
      sp.set('season', String(params.season));
    }

    return fetchWithAuth<{ ok: boolean; items: SynergyPair[] }>(`${this.BASE}/synergy?${sp.toString()}`);
  }
}
