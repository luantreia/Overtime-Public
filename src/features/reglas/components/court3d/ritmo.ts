import { duracionDe, type CourtMode, type Decision, type Formato } from './constants';
import { calcularFrame } from './escenas';

// La coreografía está escrita en sus propios segundos. Acá se decide a qué velocidad se pasa:
// un tramo cuya nota no llega a leerse se reproduce más lento, hasta que alcance el tiempo.

const LETRAS_POR_SEGUNDO = 19;
const RESPIRO = 0.5;
const PASO = 0.05;

export interface Tramo {
  nota: string;
  desde: number;
  hasta: number;
  /** Segundos reales que queda en pantalla. */
  dura: number;
}

const cache = new Map<string, Tramo[]>();

export const tramosDe = (mode: CourtMode, fmt: Formato, decision: Decision | null = 'atajar'): Tramo[] => {
  const clave = `${mode}-${fmt}-${decision}`;
  const guardado = cache.get(clave);
  if (guardado) return guardado;
  const total = duracionDe(mode, fmt, decision);
  const tramos: Tramo[] = [];
  for (let i = 0; i * PASO < total; i += 1) {
    const { nota } = calcularFrame(mode, i * PASO, fmt, decision);
    const ultimo = tramos[tramos.length - 1];
    if (ultimo?.nota === nota) continue;
    if (ultimo) ultimo.hasta = i * PASO;
    tramos.push({ nota, desde: i * PASO, hasta: total, dura: 0 });
  }
  tramos.forEach((x) => {
    x.dura = Math.max(x.hasta - x.desde, x.nota.length / LETRAS_POR_SEGUNDO + RESPIRO);
  });
  cache.set(clave, tramos);
  return tramos;
};

/** Cuántos segundos de coreografía pasan por cada segundo real en el instante `t`. */
export const velocidadEn = (mode: CourtMode, fmt: Formato, t: number, decision: Decision | null = 'atajar'): number => {
  const tramos = tramosDe(mode, fmt, decision);
  const actual = tramos.find((x) => t < x.hasta) ?? tramos[tramos.length - 1];
  return (actual.hasta - actual.desde) / actual.dura;
};
