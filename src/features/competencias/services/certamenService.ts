import { fetchWithAuth } from '../../../utils/apiClient';

export interface CategoriaDeEdicion {
  competencia: string;
  temporada: string;
  modalidad: string;
  categoria: string;
  estado?: string;
  ganador: { _id: string; nombre: string; escudo?: string } | null;
  equipos: number;
}
export interface EdicionCertamen {
  _id: string;
  nombre: string;
  fechaInicio: string | null;
  fechaFin: string | null;
  estado: 'proxima' | 'en_curso' | 'finalizada';
  categorias: CategoriaDeEdicion[];
}
export interface Certamen {
  _id: string;
  nombre: string;
  descripcion?: string;
  foto?: string | null;
  organizacion?: { _id: string; nombre: string; logo?: string };
  categorias: { _id: string; nombre: string; modalidad: string; categoria: string; estado?: string }[];
  /** De la más nueva a la más vieja. */
  ediciones: EdicionCertamen[];
}

export const CertamenService = {
  getById: (id: string) => fetchWithAuth<Certamen>(`/certamenes/${id}`),
};
