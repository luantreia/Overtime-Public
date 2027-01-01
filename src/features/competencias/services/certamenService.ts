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
export interface Anfitriona { _id: string; nombre: string; logo?: string | null }
export interface EdicionCertamen {
  _id: string;
  nombre: string;
  fechaInicio: string | null;
  fechaFin: string | null;
  estado: 'proxima' | 'en_curso' | 'finalizada';
  categorias: CategoriaDeEdicion[];
  /** Organizaciones que reciben esta edición. */
  anfitrionas?: Anfitriona[];
}
export interface Certamen {
  _id: string;
  nombre: string;
  descripcion?: string;
  foto?: string | null;
  organizacion?: { _id: string; nombre: string; logo?: string };
  categorias: { _id: string; nombre: string; modalidad: string; categoria: string; estado?: string; rankedEnabled?: boolean }[];
  /** De la más nueva a la más vieja. */
  ediciones: EdicionCertamen[];
}

/** Sólo categorías de LoD: no hay ediciones con equipos y campeón, cada una tiene su ranking por cuartos del año. */
export const esLod = (c: Pick<Certamen, 'categorias'>) => c.categorias.length > 0 && c.categorias.every((x) => x.rankedEnabled);

export const CertamenService = {
  /** Para una competencia suelta: quién recibe esa temporada. */
  anfitrionas: (temporadaId: string) => fetchWithAuth<Anfitriona[]>(`/anfitrionas?temporada=${temporadaId}`),
  getById: (id: string) => fetchWithAuth<Certamen>(`/certamenes/${id}`),
};
