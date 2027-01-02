type Herramientas = {
  gtag?: (comando: 'event', nombre: string, datos?: Record<string, string>) => void;
  clarity?: (comando: 'event', nombre: string) => void;
};

/**
 * Registra una acción importante en Google Analytics y Clarity (se cargan en public/index.html).
 * Nunca pasar datos personales. Sin las herramientas (localhost, bloqueadores) no hace nada.
 */
export const registrarEvento = (
  nombre:
    | 'sign_up'
    | 'quiero_jugar'
    | 'reclamar_ficha'
    | 'reglas_jugada'
    | 'reglas_decision'
    | 'reglas_completado'
    | 'reglas_clic_jugar',
  datos: Record<string, string> = {},
): void => {
  try {
    const { gtag, clarity } = window as unknown as Herramientas;
    gtag?.('event', nombre, datos);
    clarity?.('event', nombre);
  } catch {
    // Medir nunca puede romper la acción del usuario.
  }
};
