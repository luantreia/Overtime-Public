import type { PartidoEstado } from '../types/modelos.generado';

type EquipoDePartido = { id?: string; _id?: string; nombre?: string };
type ConBaja = {
  estado?: PartidoEstado;
  baja?: { equipo?: unknown; efecto: 'perdido' | 'anulado' } | null;
  equipoLocal?: EquipoDePartido;
  equipoVisitante?: EquipoDePartido;
};

/**
 * Por qué un partido no se jugó o no cuenta cuando un equipo se bajó con el torneo empezado.
 * null: el partido no tiene que ver con una baja, o la organización ya lo cambió a mano.
 */
export const motivoPorBaja = ({ baja, estado, equipoLocal, equipoVisitante }: ConBaja): { etiqueta: string; detalle: string } | null => {
  if (!baja || (baja.efecto === 'perdido' && estado !== 'cancelado')) return null;
  const esElQueSeBajo = (e?: EquipoDePartido) => !!e && String(e._id ?? e.id) === String(baja.equipo);
  const visitante = esElQueSeBajo(equipoVisitante);
  const seBajo = (visitante ? equipoVisitante : equipoLocal)?.nombre ?? 'un equipo';
  const rival = (visitante ? equipoLocal : equipoVisitante)?.nombre ?? 'el rival';
  if (baja.efecto === 'perdido') return { etiqueta: 'No se jugó', detalle: `Se bajó ${seBajo}: los puntos son para ${rival}.` };
  return estado === 'cancelado'
    ? { etiqueta: 'No se jugó', detalle: `Se bajó ${seBajo}: no cuenta para la tabla.` }
    : { etiqueta: 'No cuenta', detalle: `Se bajó ${seBajo}: este resultado no cuenta para la tabla.` };
};
