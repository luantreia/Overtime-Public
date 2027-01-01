// Medidas del muñeco y gesto de tiro. Las comparten la coreografía (dónde está la pelota cuando
// la tiene en la mano) y el dibujo (dónde está el brazo): si cada una tuviera su copia, la pelota
// se despegaría de la mano.

/** Más grande que a escala real: un jugador de verdad sería de pocos píxeles en 18 m. */
export const ESCALA = 1.3;
export const ALTO_HOMBRO = 0.94;
export const ANCHO_HOMBRO = 0.33;
export const LARGO_BRAZO = 0.52;
/** Radio de la pelota: su altura se mide desde apoyada en el piso. */
export const RADIO_PELOTA = 0.3;

/** Fracción del gesto en la que la pelota sale de la mano. */
export const SUELTA = 0.6;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const suave = (k: number) => k * k * (3 - 2 * k);

/** Ángulo del brazo: 0 = colgando, π = arriba, 3π/2 = adelante. Carga atrás y pasa por arriba. */
export const anguloTiro = (k: number): number => {
  if (k < 0.42) return 2.5 * suave(clamp01(k / 0.42));
  if (k < 0.68) return 2.5 + 2.2 * clamp01((k - 0.42) / 0.26);
  return 4.7 + (2 * Math.PI - 4.7) * suave(clamp01((k - 0.68) / 0.32));
};

/** Posición de la pelota en la mano que tira. */
export const manoDeTiro = (j: { x: number; y: number; z: number; mira: 1 | -1 }, k: number) => {
  const a = anguloTiro(k);
  return {
    x: j.x - j.mira * Math.sin(a) * LARGO_BRAZO * ESCALA,
    y: Math.max(0, j.y + (ALTO_HOMBRO - Math.cos(a) * LARGO_BRAZO) * ESCALA - RADIO_PELOTA),
    z: j.z + j.mira * ANCHO_HOMBRO * ESCALA,
  };
};

/** Pelota sostenida con las dos manos; `manos` es cuánto están estirados los brazos (0..1). */
export const manosAdelante = (manos: number) => {
  const a = (manos * Math.PI) / 2;
  return {
    frente: Math.sin(a) * LARGO_BRAZO * ESCALA + 0.2,
    y: (ALTO_HOMBRO - Math.cos(a) * LARGO_BRAZO) * ESCALA - RADIO_PELOTA,
  };
};
