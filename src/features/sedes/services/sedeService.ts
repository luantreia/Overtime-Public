import { fetchWithAuth } from '../../../utils/apiClient';

export interface Sede {
  id: string;
  _id?: string;
  nombre: string;
  direccion?: string;
  coordenadas?: {
    lat: number;
    lng: number;
  };
  canchas?: string[];
  /** Dueño: una organización O un equipo (o ninguno). */
  organizacion?: {
    _id: string;
    nombre: string;
    logo?: string;
  } | string | null;
  equipo?: { _id: string; nombre: string; escudo?: string } | string | null;
  /** Con quién comparte el dueño la sede y para qué. */
  compartidaCon?: {
    tipo: 'equipo' | 'organizacion';
    equipo?: { _id: string; nombre: string; escudo?: string } | null;
    organizacion?: { _id: string; nombre: string; logo?: string } | null;
    usos: ('local' | 'jornadas' | 'eventos' | 'actividades')[];
  }[];
}

/** Algo fijo de todas las semanas al que se puede ir. */
export interface ActividadAbierta {
  _id: string;
  nombre: string;
  tipo: string;
  diaSemana: string;
  horaInicio: string;
  horaFin: string;
  abiertoA: 'cualquiera' | 'inscriptos';
}

export interface ActividadDeSede {
  sede: string;
  abiertas: ActividadAbierta[];
  /** Hay algo fijo que no es abierto (entrena un equipo). No se sabe cuál ni cuándo. */
  cerrada: boolean;
}

export class SedeService {
  private static readonly API_ENDPOINT = '/sedes';

  static async getAll(): Promise<Sede[]> {
    const data = await fetchWithAuth<any[]>(this.API_ENDPOINT);
    return data.map(item => ({ ...item, id: item._id || item.id }));
  }

  static getActividad(): Promise<ActividadDeSede[]> {
    return fetchWithAuth<ActividadDeSede[]>(`${this.API_ENDPOINT}/actividad`);
  }

  static async getById(id: string): Promise<Sede> {
    const data = await fetchWithAuth<any>(`${this.API_ENDPOINT}/${id}`);
    return { ...data, id: data._id || data.id };
  }

  static async getByOrganizacion(organizacionId: string): Promise<Sede[]> {
    const data = await fetchWithAuth<any[]>(`${this.API_ENDPOINT}?organizacion=${organizacionId}`);
    return data.map(item => ({ ...item, id: item._id || item.id }));
  }
}
