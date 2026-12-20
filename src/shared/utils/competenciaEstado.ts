import type { CompetenciaEstado } from '../types/modelos.generado';

// Variante visual de una competencia. 'proximamente' es un bucket de UI (no un valor del
// backend): agrupa 'programada' y 'en_creacion'. Antes el mapeo era por includes() de strings y
// todo lo que no matcheaba (incluida 'cancelada') caía en "Próximas".
export type CompetenciaEstadoVariante = 'proximamente' | 'en_curso' | 'finalizada' | 'cancelada';

const VARIANTE_POR_ESTADO: Record<CompetenciaEstado, CompetenciaEstadoVariante> = {
  programada: 'proximamente',
  en_creacion: 'proximamente',
  en_curso: 'en_curso',
  finalizada: 'finalizada',
  cancelada: 'cancelada',
};

export const mapEstadoVariante = (estado?: string | null): CompetenciaEstadoVariante =>
  VARIANTE_POR_ESTADO[estado as CompetenciaEstado] ?? 'proximamente';
