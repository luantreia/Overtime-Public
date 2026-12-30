import { mapEstadoVariante, type CompetenciaEstadoVariante } from '../../../shared/utils/competenciaEstado';
import type { Competencia } from '../services/competenciaService';

/** Una competencia como la nombra la gente: el certamen con todas sus categorías, o una suelta. */
export interface ItemCompetencia {
  id: string;
  enlace: string;
  nombre: string;
  foto?: string;
  variante: CompetenciaEstadoVariante;
  /** "6 categorías" o "Foam · Mixto". */
  detalle: string;
  esGrupo: boolean;
  categorias: Competencia[];
}

const ORDEN: Record<CompetenciaEstadoVariante, number> = { en_curso: 0, proximamente: 1, finalizada: 2, cancelada: 3 };
export const porEstado = (a: { variante: CompetenciaEstadoVariante }, b: { variante: CompetenciaEstadoVariante }) => ORDEN[a.variante] - ORDEN[b.variante];

/** Respeta el orden en que vienen: el grupo queda donde estaba su primera categoría. */
export function agruparCompetencias(competencias: Competencia[]): ItemCompetencia[] {
  const grupos = new Map<string, Competencia[]>();
  for (const c of competencias) {
    const clave = c.certamen?._id ?? c.id;
    grupos.set(clave, [...(grupos.get(clave) ?? []), c]);
  }
  return [...grupos].map(([clave, categorias]) => {
    const [c] = categorias;
    // Con una sola categoría no hay nada que elegir: se entra directo.
    if (categorias.length === 1) {
      return {
        id: c.id, enlace: `/competencias/${c.id}`, nombre: c.nombre, foto: c.foto || c.imagen, variante: mapEstadoVariante(c.estado),
        detalle: [c.modalidad, c.categoria].filter(Boolean).join(' · '), esGrupo: false, categorias,
      };
    }
    const variantes = categorias.map((x) => mapEstadoVariante(x.estado));
    // Las que se dejaron de jugar no cuentan, salvo que no quede ninguna.
    const vigentes = variantes.filter((v) => ORDEN[v] < ORDEN.finalizada).length;
    const n = vigentes || categorias.length;
    return {
      id: clave, enlace: `/certamenes/${clave}`, nombre: c.certamen!.nombre, foto: c.certamen!.foto || categorias.find((x) => x.foto)?.foto,
      variante: [...variantes].sort((a, b) => ORDEN[a] - ORDEN[b])[0], detalle: `${n} ${n === 1 ? 'categoría' : 'categorías'}`, esGrupo: true, categorias,
    };
  });
}
