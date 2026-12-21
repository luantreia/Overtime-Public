import { fetchWithAuth } from '../../../utils/apiClient';
import type { FaseEstado, FaseTipo } from '../../../shared/types/modelos.generado';

export interface Fase {
  _id: string;
  nombre: string;
  tipo?: FaseTipo;
  estado?: FaseEstado;
  temporada?: string;
}

export class FaseService {
  private static readonly API_ENDPOINT = '/fases';

  static async getByTemporada(temporadaId: string): Promise<Fase[]> {
    return fetchWithAuth<Fase[]>(`${this.API_ENDPOINT}?temporada=${temporadaId}`);
  }
}
