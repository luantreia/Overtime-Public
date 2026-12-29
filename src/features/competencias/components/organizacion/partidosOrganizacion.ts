import { PartidoService, type Partido } from '../../../partidos/services/partidoService';

/**
 * Sólo lo que muestra la página de la organización. El listado trae cada partido con su fase,
 * competencia y participaciones enteras (unos 6 KB por partido): guardarlo así llenaría la caché
 * persistida en el navegador con el historial de una liga.
 */
const resumir = (p: Partido): Partido => ({
  id: p.id || p._id || '',
  nombre: p.nombre,
  equipoLocal: p.equipoLocal && { id: p.equipoLocal.id, nombre: p.equipoLocal.nombre, escudo: p.equipoLocal.escudo },
  equipoVisitante: p.equipoVisitante && { id: p.equipoVisitante.id, nombre: p.equipoVisitante.nombre, escudo: p.equipoVisitante.escudo },
  fecha: p.fecha,
  hora: p.hora,
  estado: p.estado,
  marcadorLocal: p.marcadorLocal,
  marcadorVisitante: p.marcadorVisitante,
  competencia: p.competencia && { nombre: p.competencia.nombre },
  sede: p.sede && { _id: p.sede._id, nombre: p.sede.nombre },
  modoEstadisticas: p.modoEstadisticas,
  modoVisualizacion: p.modoVisualizacion,
  sets: (p.sets ?? []).map((s) => ({ _id: s?._id ?? s })),
});

/** "Liga Foam Mixto Dodgeball Buenos Aires" → "Liga Foam Mixto": en su página la organización ya se sabe. */
export const nombreCorto = (nombre: string, organizacion: string) =>
  nombre.replace(organizacion, '').replace(/^[\s·-]+|[\s·-]+$/g, '') || nombre;

/** `confiables` deja afuera los vencidos sin resultado y los de fecha a confirmar. */
const traer = async (competencia: string[], filtros: Record<string, unknown> = {}): Promise<Partido[]> =>
  (await PartidoService.getAll({ competencia, confiables: 'true', ...filtros })).map(resumir);

const momento = (p: Partido) => (p.fecha ? new Date(p.fecha).getTime() : 0);

/** En vivo primero, después del más cercano al más lejano. */
export const traerProximos = async (competencias: string[]): Promise<Partido[]> =>
  (await traer(competencias, { estado: ['en_juego', 'programado'] })).sort(
    (a, b) => Number(b.estado === 'en_juego') - Number(a.estado === 'en_juego') || momento(a) - momento(b),
  );

export const traerUltimos = (competencias: string[]): Promise<Partido[]> =>
  traer(competencias, { estado: 'finalizado', limit: 12 });

export const traerHistorial = (competencias: string[]): Promise<Partido[]> => traer(competencias);

/** Dónde abrir el calendario: en el próximo partido o, si no hay, en el último jugado. */
export const fechaParaAbrir = (partidos: Partido[], ahora = Date.now()): Date | undefined => {
  const fechas = partidos.map(momento).filter(Boolean).sort((a, b) => a - b);
  const elegida = fechas.find((f) => f >= ahora) ?? fechas[fechas.length - 1];
  return elegida ? new Date(elegida) : undefined;
};
