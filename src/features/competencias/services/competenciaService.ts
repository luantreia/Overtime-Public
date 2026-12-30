import { fetchWithAuth } from '../../../utils/apiClient';
import type {
  CompetenciaCategoria,
  CompetenciaEstado,
  CompetenciaModalidad,
  CompetenciaTipo,
} from '../../../shared/types/modelos.generado';

export interface Competencia {
  id: string;
  nombre: string;
  descripcion?: string;
  fechaInicio?: string;
  fechaFin?: string;
  estado?: CompetenciaEstado;
  tipo?: CompetenciaTipo;
  modalidad?: CompetenciaModalidad;
  categoria?: CompetenciaCategoria;
  imagen?: string;
  equipos?: number;
  organizacion?: { _id?: string; id?: string; nombre: string; logo?: string; nueva?: boolean };
  /** De qué certamen es categoría. null = va sola. */
  certamen?: { _id: string; nombre: string; tipo?: string; foto?: string | null } | null;
  [key: string]: any;
}

export class CompetenciaService {
  private static readonly API_ENDPOINT = '/competencias';

  static async getAll(filters?: Record<string, any>): Promise<Competencia[]> {
    const queryParams = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          queryParams.append(key, String(value));
        }
      });
    }

    const url = queryParams.toString() ? `${this.API_ENDPOINT}?${queryParams}` : this.API_ENDPOINT;
    const data = await fetchWithAuth<any[]>(url);
    return data.map(item => ({ ...item, id: item._id || item.id }));
  }

  static async getById(id: string): Promise<Competencia> {
    const data = await fetchWithAuth<any>(`${this.API_ENDPOINT}/${id}`);
    return { ...data, id: data._id || data.id };
  }

  static async getDetalle(id: string): Promise<Competencia> {
    const data = await fetchWithAuth<any>(`${this.API_ENDPOINT}/${id}/detalle`);
    return { ...data, id: data._id || data.id };
  }

  static async create(data: Omit<Competencia, 'id'>): Promise<Competencia> {
    return fetchWithAuth<Competencia>(`${this.API_ENDPOINT}`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async update(id: string, data: Partial<Competencia>): Promise<Competencia> {
    return fetchWithAuth<Competencia>(`${this.API_ENDPOINT}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  static async delete(id: string): Promise<void> {
    return fetchWithAuth<void>(`${this.API_ENDPOINT}/${id}`, {
      method: 'DELETE',
    });
  }

  static async getByEstado(estado: string): Promise<Competencia[]> {
    return fetchWithAuth<Competencia[]>(`${this.API_ENDPOINT}?estado=${estado}`);
  }

  static async getActivas(): Promise<Competencia[]> {
    return this.getByEstado('en_curso');
  }

}
