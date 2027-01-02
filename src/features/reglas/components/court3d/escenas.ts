import {
  DECIDE,
  FONDO_ROJO,
  FONDO_AZUL,
  FORMATOS,
  Z_COLA,
  Z_SHAGGERS,
  ZS_JUGADORES,
  posicionesPelotas,
  duenioPelota,
  type CourtMode,
  type Decision,
  type Formato,
} from './constants';
import { manoDeTiro, manosAdelante, SUELTA } from './postura';

// Cada escena es una función pura (tiempo, formato) -> qué se ve en ese instante.
// El componente 3D solo dibuja lo que sale de acá, así que toda la coreografía vive
// en este archivo y se puede leer (y corregir contra el reglamento) sin tocar three.js.

export type Equipo = 'rojo' | 'azul';
export type EstadoJugador = 'vivo' | 'eliminado' | 'shagger';

export interface JugadorFrame {
  id: string;
  equipo: Equipo;
  x: number;
  z: number;
  /** Altura sobre el piso: >0 solo mientras está en el aire (jugada de sacrificio). */
  y: number;
  estado: EstadoJugador;
  /** Hacia dónde mira: 1 = hacia +X, -1 = hacia -X. Cada equipo mira al rival. */
  mira: 1 | -1;
  /**
   * Rumbo libre en radianes, para cuando mirar al rival no alcanza: el shagger que se agacha a
   * juntar una pelota tiene que mirarla a ella, no al otro lado de la cancha. Si no está, manda
   * `mira`. 0 = hacia +Z (el frente de la cámara), π/2 = hacia +X.
   */
  rumbo?: number;
  /** 0 = manos al costado; 1 = brazos estirados adelante (agarrar, tirar, atajar, bloquear). */
  manos: number;
  /** 0..1, gesto de tiro por encima del hombro. La pelota sale de la mano en `SUELTA`. */
  tiro?: number;
  /** Protagonista de este momento: lleva un aro en el piso. */
  destacado?: boolean;
  /** 0..1, destello momentáneo del cuerpo (impacto, atajada). */
  pulso: number;
}

export interface PelotaFrame {
  id: string;
  x: number;
  z: number;
  /** Altura sobre el piso: >0 solo mientras vuela. */
  y: number;
  duenio: Equipo | 'libre';
  /** Una pelota sin activar se puede atajar pero no elimina (arrancada). */
  activada: boolean;
  /** Ya no puede eliminar a nadie: se dibuja apagada. */
  muerta: boolean;
  /** Va tirada por el aire: se dibuja con estela. */
  volando?: boolean;
}

/** Hacia dónde mira la cámara y cuánto se acerca (1 = cancha entera). */
export interface Foco {
  x: number;
  z: number;
  zoom: number;
}

export interface Efecto {
  tipo: 'golpe' | 'atajada' | 'bloqueo';
  x: number;
  y: number;
  z: number;
  /** 0..1, avance de la onda. */
  k: number;
}

export interface Cartel {
  texto: string;
  tono: 'malo' | 'bueno' | 'neutro';
  x: number;
  y: number;
  z: number;
}

export interface Marcador {
  rojo: number;
  azul: number;
  reloj: string;
}

export interface Frame {
  jugadores: JugadorFrame[];
  pelotas: PelotaFrame[];
  /** Texto corto que acompaña este instante de la animación. */
  nota: string;
  foco: Foco;
  efectos: Efecto[];
  cartel: Cartel | null;
  marcador: Marcador | null;
  /** 0..1, velo blanco para pasar de una situación a otra dentro de la misma escena. */
  fundido: number;
}

const GENERAL: Foco = { x: 0, z: 0, zoom: 1 };

const armar = (base: Pick<Frame, 'jugadores' | 'pelotas' | 'nota'> & Partial<Frame>): Frame => ({
  foco: GENERAL,
  efectos: [],
  cartel: null,
  marcador: null,
  fundido: 0,
  ...base,
});

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const suave = (k: number) => k * k * (3 - 2 * k);
/** Progreso 0..1 con arranque y frenada suaves dentro de la ventana [desde, hasta]. */
const tramo = (t: number, desde: number, hasta: number) => suave(clamp01((t - desde) / (hasta - desde)));
/** Progreso 0..1 a velocidad constante: para el vuelo de una pelota, que no desacelera. */
const lineal = (t: number, desde: number, hasta: number) => clamp01((t - desde) / (hasta - desde));
const mezcla = (a: number, b: number, k: number) => a + (b - a) * k;
/** Campana 0 -> 1 -> 0: sirve para el arco de un tiro y para los destellos. */
const campana = (k: number) => Math.sin(Math.PI * clamp01(k));

/** Recorrido por varios puntos encadenados, con k de 0 a 1 sobre el total. */
const camino = (k: number, puntos: { x: number; z: number }[]) => {
  if (puntos.length === 1) return puntos[0];
  const avance = clamp01(k) * (puntos.length - 1);
  const i = Math.min(Math.floor(avance), puntos.length - 2);
  const f = avance - i;
  return { x: mezcla(puntos[i].x, puntos[i + 1].x, f), z: mezcla(puntos[i].z, puntos[i + 1].z, f) };
};

/** Movimiento de cámara: pasa suave de un encuadre al siguiente. Cada clave es [segundo, foco]. */
const camara = (t: number, claves: [number, Foco][]): Foco => {
  let i = 0;
  while (i < claves.length - 1 && t >= claves[i + 1][0]) i += 1;
  const [desde, a] = claves[i];
  const siguiente = claves[i + 1];
  if (!siguiente) return a;
  const [hasta, b] = siguiente;
  const k = tramo(t, desde, hasta);
  return { x: mezcla(a.x, b.x, k), z: mezcla(a.z, b.z, k), zoom: mezcla(a.zoom, b.zoom, k) };
};

const efecto = (tipo: Efecto['tipo'], t: number, cuando: number, x: number, y: number, z: number): Efecto[] =>
  t >= cuando && t < cuando + 0.7 ? [{ tipo, x, y, z, k: lineal(t, cuando, cuando + 0.7) }] : [];

const cartelSobre = (
  j: { x: number; y?: number; z: number },
  texto: string,
  tono: Cartel['tono']
): Cartel => ({ texto, tono, x: j.x, y: (j.y ?? 0) + 2.3, z: j.z });

const miraDe = (equipo: Equipo): 1 | -1 => (equipo === 'rojo' ? 1 : -1);
const fondoDe = (equipo: Equipo) => (equipo === 'rojo' ? FONDO_ROJO + 0.5 : FONDO_AZUL - 0.5);

const jugador = (
  id: string,
  equipo: Equipo,
  x: number,
  z: number,
  extra: Partial<JugadorFrame> = {}
): JugadorFrame => ({ id, equipo, x, z, y: 0, estado: 'vivo', mira: miraDe(equipo), manos: 0, pulso: 0, ...extra });

const pelota = (id: string, x: number, z: number, extra: Partial<PelotaFrame> = {}): PelotaFrame => ({
  id,
  x,
  z,
  y: 0,
  duenio: 'libre',
  activada: true,
  muerta: false,
  ...extra,
});

/** Los 6 de cada equipo parados sobre su línea de fondo, como arranca cada set. */
const enLineaDeFondo = (equipo: Equipo): JugadorFrame[] =>
  ZS_JUGADORES.map((z, i) => jugador(`${equipo}${i}`, equipo, fondoDe(equipo), z));

/** Reparto típico durante el juego: 3 adelante, 2 al medio, 1 atrás. */
const formacionJuego = (equipo: Equipo): { x: number; z: number }[] => {
  const s = equipo === 'rojo' ? -1 : 1;
  return [
    { x: s * 2.4, z: -3.2 },
    { x: s * 2.6, z: 0 },
    { x: s * 2.4, z: 3.2 },
    { x: s * 5.1, z: -1.8 },
    { x: s * 5.3, z: 1.8 },
    { x: s * 7.3, z: 0 },
  ];
};

const enJuego = (equipo: Equipo): JugadorFrame[] =>
  formacionJuego(equipo).map((p, i) => jugador(`${equipo}${i}`, equipo, p.x, p.z));

const shaggers = (): JugadorFrame[] => [
  ...[-7.6, -5.4, -3.2].map((x, i) => jugador(`sr${i}`, 'rojo', x, Z_SHAGGERS, { estado: 'shagger' })),
  ...[3.2, 5.4, 7.6].map((x, i) => jugador(`sa${i}`, 'azul', x, Z_SHAGGERS, { estado: 'shagger' })),
];

/**
 * Puesto en la cola: el 0 es el frente, el próximo en volver a entrar. El frente está del lado de
 * la línea de fondo, porque por ahí se entra (Cloth 25.2 / Foam 24.2).
 */
const puestoCola = (equipo: Equipo, i: number) => ({
  x: (equipo === 'rojo' ? -1 : 1) * (8.6 - i * 0.68),
  z: Z_COLA,
});

/** Un jugador que quedó out: se lo marca y camina hasta su lugar en la cola. */
const eliminar = (j: JugadorFrame, t: number, cuando: number, puesto: number, llega = 2.8): JugadorFrame => {
  // Sale por el costado y recién afuera va a la cola: derecho, atravesaba a sus compañeros.
  const lado = j.equipo === 'rojo' ? -1 : 1;
  const salida = { x: lado * Math.max(3.8, Math.abs(j.x)), z: 5.1 };
  const p = camino(tramo(t, cuando + 0.6, cuando + llega), [
    { x: j.x, z: j.z },
    salida,
    puestoCola(j.equipo, puesto),
  ]);
  return {
    ...j,
    ...p,
    estado: 'eliminado',
    manos: 0,
    tiro: undefined,
    destacado: t < cuando + 1.6,
    pulso: campana(lineal(t, cuando, cuando + 0.6)),
  };
};

/**
 * Pelota de un tiro completo: en la mano mientras carga, y desde la suelta vuela hasta `hasta`.
 * `gesto` es la ventana del gesto entero; la suelta cae en la fracción SUELTA.
 */
const tiroDe = (gesto: [number, number], pega: number) => {
  const suelta = mezcla(gesto[0], gesto[1], SUELTA);
  return {
    suelta,
    k: (t: number) => lineal(t, gesto[0], gesto[1]),
    posicion: (t: number, j: JugadorFrame, hasta: { x: number; y: number; z: number }) => {
      const mano = manoDeTiro(j, Math.min(lineal(t, gesto[0], gesto[1]), SUELTA));
      const k = lineal(t, suelta, pega);
      return {
        x: mezcla(mano.x, hasta.x, k),
        y: mezcla(mano.y, hasta.y, k) + campana(k) * 0.35,
        z: mezcla(mano.z, hasta.z, k),
        volando: t >= suelta && t < pega,
      };
    },
  };
};

// ---------------------------------------------------------------------------
// Escena 1: posiciones iniciales
// ---------------------------------------------------------------------------

const escenaPosiciones = (t: number, fmt: Formato): Frame => {
  const respirar = Math.sin(t * 2.2) * 0.08;
  const zs = posicionesPelotas(fmt);

  const jugadores = [
    ...enLineaDeFondo('rojo').map((j) => ({ ...j, x: j.x + respirar })),
    ...enLineaDeFondo('azul').map((j) => ({ ...j, x: j.x - respirar })),
    ...shaggers(),
  ];

  const pelotas = zs.map((z, i) =>
    pelota(`p${i}`, 0, z, { duenio: duenioPelota(fmt, z), activada: false })
  );

  const nota =
    t < 2.6
      ? `6 por equipo en su línea de fondo y ${zs.length} pelotas en el centro.`
      : t < 5.2
        ? 'Afuera, los shaggers: juntan las pelotas que se van.'
        : 'Del otro lado, la cola: ahí esperan los eliminados.';

  // Plano general fijo: es la escena que ubica, tiene que verse todo junto.
  const nombraShaggers = t >= 2.6 && t < 5.2;

  return armar({
    jugadores: jugadores.map((j) => ({ ...j, destacado: nombraShaggers && j.estado === 'shagger' })),
    pelotas,
    nota,
  });
};

// ---------------------------------------------------------------------------
// Escena 2: la arrancada (opening rush)
// ---------------------------------------------------------------------------

/** A cada pelota le asigna el jugador libre más cercano en Z. */
const asignarPelotas = (jugadores: JugadorFrame[], objetivos: number[]) => {
  const disponibles = [...jugadores];
  const mapa = new Map<string, number>();
  objetivos.forEach((bz) => {
    if (!disponibles.length) return;
    let mejor = 0;
    disponibles.forEach((j, idx) => {
      if (Math.abs(j.z - bz) < Math.abs(disponibles[mejor].z - bz)) mejor = idx;
    });
    mapa.set(disponibles.splice(mejor, 1)[0].id, bz);
  });
  return mapa;
};

const escenaApertura = (t: number, fmt: Formato): Frame => {
  const spec = FORMATOS[fmt];
  const zs = posicionesPelotas(fmt);
  const act = spec.activacion;

  const corre = tramo(t, 1.0, 2.7);
  const vuelve = tramo(t, 3.0, 4.9);

  const disputada = zs.find((z) => duenioPelota(fmt, z) === 'libre');
  const objetivosDe = (equipo: Equipo) => {
    const propias = zs.filter((z) => duenioPelota(fmt, z) === equipo);
    // La pelota del medio (solo Cloth) la van a buscar los dos equipos.
    return disputada !== undefined ? [...propias, disputada] : propias;
  };

  const baseRojo = enLineaDeFondo('rojo');
  const baseAzul = enLineaDeFondo('azul');
  const asignRojo = asignarPelotas(baseRojo, objetivosDe('rojo'));
  const asignAzul = asignarPelotas(baseAzul, objetivosDe('azul'));

  const posiciones = new Map<string, { x: number; z: number }>();

  const moverEquipo = (base: JugadorFrame[], asign: Map<string, number>): JugadorFrame[] => {
    const s = base[0].equipo === 'rojo' ? -1 : 1;
    return base.map((j) => {
      const objetivo = asign.get(j.id);
      const inicio = fondoDe(j.equipo);
      let x: number;
      let z: number;
      let manos = 0;

      if (objetivo !== undefined) {
        // Va a buscar su pelota al centro y se la lleva bien atrás de su línea: la que tiene que
        // cruzarla del todo es la pelota, que va adelante del cuerpo en sus manos.
        // El azul llega tarde a la disputada y frena antes: ahí no puede haber contacto (Cloth 13.9).
        const llegada = objetivo === disputada && j.equipo === 'azul' ? 1.9 : 0.75;
        x = mezcla(mezcla(inicio, s * llegada, corre), s * (act + 1.7), vuelve);
        z = mezcla(mezcla(j.z, objetivo, corre), mezcla(objetivo, j.z, 0.6), vuelve);
        manos = objetivo === disputada && j.equipo === 'azul' ? 0 : tramo(t, 2.1, 2.7) * 0.8;
      } else {
        // Los demás avanzan y se abren detrás de la línea.
        x = mezcla(inicio, s * (act + 0.5), corre);
        z = j.z;
      }
      posiciones.set(j.id, { x, z });
      return { ...j, x, z, manos };
    });
  };

  const jugadores = [...moverEquipo(baseRojo, asignRojo), ...moverEquipo(baseAzul, asignAzul), ...shaggers()];

  const llevaLaPelota = (z: number): string | undefined => {
    const duenio = duenioPelota(fmt, z);
    // La disputada se la termina llevando el rojo; el azul llega tarde y vuelve sin nada.
    const mapa = duenio === 'azul' ? asignAzul : asignRojo;
    const entrada = Array.from(mapa.entries()).find(([, bz]) => bz === z);
    return entrada?.[0];
  };

  const agarre = tramo(t, 2.5, 3.0);
  const pelotas = zs.map((z, i) => {
    const duenio = duenioPelota(fmt, z);
    const portador = llevaLaPelota(z);
    const destino = portador ? posiciones.get(portador) : undefined;
    // Una vez agarrada va en las manos: adelante del cuerpo, del lado del rival. Si la dejáramos
    // en la misma posición que el jugador quedaría escondida adentro del cuerpo.
    const frente = (duenio === 'azul' ? -1 : 1) * manosAdelante(0.8).frente;
    const x = destino ? mezcla(0, destino.x + frente, agarre) : 0;
    const zz = destino ? mezcla(z, destino.z, agarre) : z;
    // Se activa recién cuando cruzó del todo su línea (Cloth 13.11.1 / Foam 13.1).
    const lado = duenio === 'azul' ? 1 : -1;
    const activada = lado === -1 ? x <= -act - 0.15 : x >= act + 0.15;
    return pelota(`p${i}`, x, zz, { duenio, activada, y: manosAdelante(0.8).y * agarre });
  });

  const nota =
    t < 1.0
      ? 'Al silbato, todos salen a correr.'
      : t < 3.4
        ? spec.pelotaDisputada
          ? 'Cada equipo busca sus 2 pelotas; la del medio se pelea.'
          : 'Cada equipo busca sus 3 pelotas: ninguna se pelea.'
        : t < 5.6
          ? `Hay que volver con ella y cruzar la ${spec.nombreLinea}.`
          : t < 8.0
            ? `Recién ahí se activa y puede eliminar: está a ${act} m del centro.`
            : fmt === 'cloth'
              ? 'Antes de cruzarla se la puede atajar, pero no elimina a nadie.'
              : // Foam 13.1.2: a diferencia de Cloth, sin activar tampoco se puede atajar.
                'Antes de cruzarla no vale: no elimina y tampoco se puede atajar.';

  const foco = camara(t, [
    [0.8, GENERAL],
    [2.4, { x: 0, z: 0, zoom: 1.25 }],
    [3.2, { x: 0, z: 0, zoom: 1.25 }],
    [4.9, GENERAL],
  ]);
  const conPelota = (j: JugadorFrame) => (j.equipo === 'rojo' ? asignRojo : asignAzul).has(j.id);

  return armar({
    jugadores: jugadores.map((j) => ({ ...j, destacado: t >= 1 && t < 6 && conPelota(j) })),
    pelotas,
    nota,
    foco,
  });
};

// ---------------------------------------------------------------------------
// Escena 3: el tiro (eliminar por impacto directo)
//
// Desde dónde se tira cambia con el formato. En Foam el límite es la línea del medio. En Cloth
// la zona neutra es de los dos: el tirador entra a la franja y enfrente hay un azul parado en
// la misma franja, que es lo que hace entender que el espacio es compartido (Rule 1.4.2).
// ---------------------------------------------------------------------------

const escenaLanzamiento = (t: number, fmt: Formato): Frame => {
  const spec = FORMATOS[fmt];
  const nz = spec.zonaNeutra;
  const rojos = enJuego('rojo');
  const azules = enJuego('azul');
  const tirador = rojos[1];
  const objetivo = azules[1];
  const vecino = azules[0]; // el azul que comparte la zona neutra con el tirador

  // En Cloth los dos se meten en la franja; en Foam cada uno se queda en su mitad.
  const entra = tramo(t, 0.2, 1.2);
  const xTirador = nz === null ? tirador.x : mezcla(tirador.x, -0.8, entra);
  const posVecino =
    nz === null ? { x: vecino.x, z: vecino.z } : { x: mezcla(vecino.x, 0.9, entra), z: mezcla(vecino.z, -1.6, entra) };

  const PEGA = 2.8;
  const tiro = tiroDe([1.0, 2.5], PEGA);
  const pegado = t >= PEGA;
  const tiradorAhora: JugadorFrame = { ...tirador, x: xTirador, tiro: tiro.k(t), destacado: t < 2.2 };
  const objetivoAhora = pegado ? eliminar(objetivo, t, PEGA, 0, 3.4) : { ...objetivo, destacado: t >= 2.2 };

  const jugadores = [
    ...rojos.map((j) => (j.id === tirador.id ? tiradorAhora : j)),
    ...azules.map((j) =>
      j.id === vecino.id ? { ...j, ...posVecino } : j.id === objetivo.id ? objetivoAhora : j
    ),
    ...shaggers(),
  ];

  // Pega en el pecho, rebota hacia el que tiró y cae: desde que toca el piso ya no vale.
  const golpe = { x: objetivo.x - 0.45, y: 0.75, z: objetivo.z };
  const caida = lineal(t, PEGA, PEGA + 0.7);
  const vuelo = tiro.posicion(t, tiradorAhora, golpe);
  const pelotas = [
    pegado
      ? pelota('p0', mezcla(golpe.x, golpe.x - 0.9, caida), mezcla(golpe.z, golpe.z + 1.3, caida), {
          y: golpe.y * (1 - caida * caida),
          duenio: 'rojo',
          muerta: caida >= 1,
        })
      : pelota('p0', vuelo.x, vuelo.z, { ...vuelo, duenio: 'rojo' }),
  ];

  const foco = camara(t, [
    [0.2, GENERAL],
    [1.2, { x: 0.3, z: 0, zoom: 1.5 }],
    [3.6, { x: 0.3, z: 0, zoom: 1.5 }],
    [4.8, { x: 2.4, z: 1.4, zoom: 1.2 }],
    [7.2, { x: 2.4, z: 1.4, zoom: 1.2 }],
    [8.6, GENERAL],
  ]);

  let nota: string;
  if (t < 1.9)
    nota =
      nz === null
        ? 'Tirás desde tu mitad, sin pisar la línea del medio.'
        : 'En la zona neutra pueden entrar los dos equipos.';
  else if (t < 4.6) nota = 'Si te pega directo, sin picar antes, quedás eliminado.';
  else if (t < 6.8) nota = 'Cuenta todo el cuerpo: también la ropa y el pelo.';
  else if (nz === null || t < 8.6) nota = 'El eliminado se va a la cola de su equipo y espera ahí.';
  else nota = 'En la zona neutra no hay contacto: el que choca queda out.';

  return armar({
    jugadores,
    pelotas,
    nota,
    foco,
    efectos: efecto('golpe', t, PEGA, golpe.x, 1, golpe.z),
    cartel: pegado && t < 5 ? cartelSobre(objetivoAhora, 'OUT', 'malo') : null,
  });
};

// ---------------------------------------------------------------------------
// Escena 4: la atajada (catch)
// ---------------------------------------------------------------------------

/**
 * Las otras dos respuestas al mismo tiro. Hasta DECIDE se ve igual que la atajada: la animación
 * espera ahí la elección y sigue por una rama o por la otra sin saltos.
 */
const escenaSinAtajar = (t: number, decision: 'esquivar' | 'bloquear'): Frame => {
  const rojos = enJuego('rojo').slice(0, 4);
  const azules = enJuego('azul');
  const vos = rojos[1];
  const PEGA = 2.6;
  const tiro = tiroDe([0.8, 2.3], PEGA);
  const tirador: JugadorFrame = { ...azules[1], tiro: tiro.k(t), destacado: t < 1.9 };
  const manos = manosAdelante(1);
  const destino = { x: vos.x + manos.frente, y: manos.y, z: vos.z };
  const vuelo = tiro.posicion(t, tirador, destino);
  const esquiva = decision === 'esquivar';
  // Sin nadie que la agarre, la pelota sigue de largo: hasta el cuerpo, o hasta picar en el fondo.
  const TOCA = esquiva ? 3.5 : 2.7;
  const pega = esquiva ? { x: -7, y: 0, z: 0.35 } : { x: vos.x + 0.45, y: destino.y, z: 0 };
  const final = esquiva ? { x: -10, z: 0.55 } : { x: vos.x + 1.5, z: 1 };
  const sigue = lineal(t, PEGA, TOCA);
  const rueda = tramo(t, TOCA, TOCA + (esquiva ? 1.6 : 0.8));
  const y = esquiva ? mezcla(destino.y, 0, sigue) : destino.y * (1 - lineal(t, TOCA, TOCA + 0.45) ** 2);
  const bola =
    t < PEGA
      ? pelota('p0', vuelo.x, vuelo.z, { ...vuelo, duenio: 'azul' })
      : pelota(
          'p0',
          mezcla(mezcla(destino.x, pega.x, sigue), final.x, rueda),
          mezcla(mezcla(destino.z, pega.z, sigue), final.z, rueda),
          { y, duenio: 'azul', volando: t < TOCA, muerta: t >= TOCA }
        );

  const seCubre: JugadorFrame = { ...vos, manos: tramo(t, DECIDE, 2.5) * 0.7, destacado: t >= 1.9 };
  const vosAhora: JugadorFrame = esquiva
    ? { ...vos, z: mezcla(0, -1.4, tramo(t, DECIDE, PEGA)), destacado: t >= 1.9 }
    : t < TOCA
      ? seCubre
      : eliminar(vos, t, TOCA, 2, 3.2);

  return armar({
    jugadores: [
      ...rojos.map((j) => (j.id === vos.id ? vosAhora : j)),
      ...[0, 1].map((i) => {
        const p = puestoCola('rojo', i);
        return jugador(`rojo${4 + i}`, 'rojo', p.x, p.z, { estado: 'eliminado' });
      }),
      ...azules.map((j) => (j.id === tirador.id ? tirador : j)),
      ...shaggers(),
    ],
    pelotas: [bola],
    nota:
      t < DECIDE
        ? PREGUNTA
        : esquiva
          ? t < 4.6
            ? 'La esquivaste: seguís en juego, pero el que tiró también.'
            : 'Nadie queda eliminado y no vuelve nadie de tu cola.'
          : t < 4.6
            ? 'Sin otra pelota en la mano no hay bloqueo: te pega y quedás eliminado.'
            : 'Vas a la cola y esperás a que un compañero ataje.',
    foco: CAMARA_CATCH(t),
    efectos: esquiva ? [] : efecto('golpe', t, TOCA, pega.x, 1.2, pega.z),
    cartel:
      t >= 0.8 && t < TOCA
        ? cartelSobre(vosAhora, 'VOS', 'neutro')
        : t >= TOCA && t < 5.4
          ? cartelSobre(vosAhora, esquiva ? 'SEGUÍS' : 'OUT', esquiva ? 'neutro' : 'malo')
          : null,
  });
};

const PREGUNTA = 'Te tiran y no tenés otra pelota en la mano. ¿Qué hacés?';

const CAMARA_CATCH = (t: number) =>
  camara(t, [
    [0.2, GENERAL],
    [1.1, { x: -0.3, z: 0, zoom: 1.5 }],
    [3.3, { x: -0.3, z: 0, zoom: 1.5 }],
    [4.6, { x: -4.4, z: 1.8, zoom: 1.3 }],
    [7.2, { x: -4.4, z: 1.8, zoom: 1.3 }],
    [8.6, GENERAL],
  ]);

const escenaCatch = (t: number, decision: Decision | null): Frame => {
  if (decision === 'esquivar' || decision === 'bloquear') return escenaSinAtajar(t, decision);

  // El rojo juega con 4 en cancha y 2 esperando en la cola: así se ve la vuelta.
  const rojosEnCancha = enJuego('rojo').slice(0, 4);
  const azules = enJuego('azul');
  const atajador = rojosEnCancha[1];

  const PEGA = 2.6;
  const ENTRA = 3.6;
  const tiro = tiroDe([0.8, 2.3], PEGA);
  const atajada = t >= PEGA;
  const tirador: JugadorFrame = { ...azules[1], tiro: tiro.k(t), destacado: t < 1.9 };
  const tiradorAhora = atajada ? eliminar(azules[1], t, PEGA, 0, 3.2) : tirador;

  // Vuelve por la línea de fondo, nunca por el costado (Cloth 25.2 / Foam 24.2). Hasta que no
  // pisa adentro no está en juego, así que recién ahí recupera el color de su equipo.
  const vuelta = lineal(t, ENTRA, 6.8);
  const entrando = camino(vuelta, [
    puestoCola('rojo', 0),
    { x: FONDO_ROJO - 0.9, z: 4.9 },
    { x: FONDO_ROJO - 0.9, z: 2.2 },
    { x: -6.6, z: 2.0 },
  ]);
  const yaEntro = entrando.x > FONDO_ROJO + 0.45 && Math.abs(entrando.z) < 4;
  const avanzaCola = tramo(t, ENTRA + 0.4, ENTRA + 1.4);
  const entra = jugador('rojo4', 'rojo', entrando.x, entrando.z, {
    estado: yaEntro ? 'vivo' : 'eliminado',
    destacado: t >= 4.4,
  });

  const jugadores = [
    ...rojosEnCancha.map((j) =>
      j.id === atajador.id
        ? { ...j, manos: tramo(t, DECIDE, 2.5), destacado: t >= 1.9 && t < 4.4, pulso: campana(lineal(t, PEGA, 3.2)) }
        : j
    ),
    entra,
    jugador('rojo5', 'rojo', mezcla(puestoCola('rojo', 1).x, puestoCola('rojo', 0).x, avanzaCola), Z_COLA, {
      estado: 'eliminado',
    }),
    ...azules.map((j) => (j.id === tirador.id ? tiradorAhora : j)),
    ...shaggers(),
  ];

  const manos = manosAdelante(1);
  const destino = { x: atajador.x + manos.frente, y: manos.y, z: atajador.z };
  const vuelo = tiro.posicion(t, tirador, destino);
  const pelotas = [
    atajada
      ? pelota('p0', destino.x, destino.z, { y: destino.y, duenio: 'rojo' })
      : pelota('p0', vuelo.x, vuelo.z, { ...vuelo, duenio: 'azul' }),
  ];

  const nota =
    decision === null
      ? PREGUNTA
      : t < DECIDE
      ? 'Mirá qué pasa si la atajás.'
      : t < 4.4
        ? 'La agarrás en el aire, antes de que pique: el que tiró queda eliminado.'
        : t < 7.2
          ? 'Y vuelve el primero de tu cola, entrando por la línea de fondo.'
          : 'Atajar es la única forma de recuperar jugadores en el set.';

  return armar({
    jugadores,
    pelotas,
    nota,
    foco: CAMARA_CATCH(t),
    efectos: efecto('atajada', t, PEGA, destino.x, 1.2, destino.z),
    cartel:
      t >= 0.8 && t < PEGA
        ? cartelSobre(atajador, 'VOS', 'neutro')
        : t >= PEGA && t < 3.4
        ? cartelSobre(atajador, '¡ATAJADA!', 'bueno')
        : t >= 3.4 && t < 4.4
          ? cartelSobre(tiradorAhora, 'OUT', 'malo')
          : t >= 4.6 && t < 7.4
            ? cartelSobre(entra, 'VUELVE', 'bueno')
            : null,
  });
};

// ---------------------------------------------------------------------------
// Escena 5: el bloqueo
// ---------------------------------------------------------------------------

const escenaBloqueo = (t: number, fmt: Formato): Frame => {
  const rojos = enJuego('rojo');
  const azules = enJuego('azul');
  const bloqueador = rojos[1];

  const PEGA = 2.4;
  const PICA = 3.9;
  const tiro = tiroDe([0.6, 2.1], PEGA);
  const bloqueado = t >= PEGA;
  const tirador: JugadorFrame = { ...azules[1], tiro: tiro.k(t), destacado: t < 1.7 };
  const firme = 0.45 + 0.5 * tramo(t, 1.5, 2.2) * (1 - tramo(t, 3.4, 4.2));

  const jugadores = [
    ...rojos.map((j) => (j.id === bloqueador.id ? { ...j, manos: firme, destacado: t >= 1.7 } : j)),
    ...azules.map((j) => (j.id === tirador.id ? tirador : j)),
    ...shaggers(),
  ];

  const manos = manosAdelante(firme);
  const choque = { x: bloqueador.x + manosAdelante(0.95).frente + 0.55, y: manosAdelante(0.95).y, z: bloqueador.z };
  const rebote = lineal(t, PEGA, PICA);
  const vuelo = tiro.posicion(t, tirador, choque);
  const pelotas = [
    // La que sostiene el rojo: es la que bloquea, queda en sus manos.
    pelota('p0', bloqueador.x + manos.frente, bloqueador.z, { y: manos.y, duenio: 'rojo' }),
    // La tirada rebota y sigue viva mientras está en el aire; muere al tocar el piso.
    bloqueado
      ? pelota('p1', mezcla(choque.x, choque.x + 2.3, rebote), mezcla(choque.z, choque.z + 2.0, rebote), {
          y: choque.y * (1 - rebote) + campana(rebote) * 1.3,
          duenio: 'azul',
          muerta: rebote >= 1,
          volando: rebote < 1,
        })
      : pelota('p1', vuelo.x, vuelo.z, { ...vuelo, duenio: 'azul' }),
  ];

  const nota =
    t < PEGA
      ? 'Con una pelota en la mano podés bloquear el tiro que viene.'
      : t < 5
        ? 'No quedás afuera. Ojo: la bloqueada sigue viva hasta que toque el piso.'
        : fmt === 'foam'
          ? 'En Foam, si el set llega a los 3 minutos se canta "No-Blocking" y ya no podés bloquear.'
          : // Cloth 21.1: perder el control no alcanza, tiene que tocar algo antes de recuperarla.
            'Si al bloquear se te escapa la tuya y no la recuperás antes de que pique, quedás out.';

  const foco = camara(t, [
    [0.1, GENERAL],
    [1.0, { x: -0.3, z: 0.3, zoom: 1.5 }],
    [4.6, { x: -0.3, z: 0.3, zoom: 1.5 }],
    [5.8, { x: -1.2, z: 0.2, zoom: 1.25 }],
    [6.8, { x: -1.2, z: 0.2, zoom: 1.25 }],
    [7.9, GENERAL],
  ]);

  return armar({
    jugadores,
    pelotas,
    nota,
    foco,
    efectos: efecto('bloqueo', t, PEGA, choque.x - 0.25, 1.2, choque.z),
    cartel: bloqueado && t < 4.2 ? cartelSobre(bloqueador, 'BLOQUEO', 'bueno') : null,
  });
};

// ---------------------------------------------------------------------------
// Escena 6: las líneas
//
// El límite no es el mismo en los dos formatos. En Foam la línea del medio te frena. En Cloth
// hay una zona neutra de 4 m (Rule 1.4.2) en la que se puede entrar: lo que elimina es tocar
// la línea de zona neutra del rival (Rule 26.4). Por eso Cloth agrega al final la jugada de
// sacrificio (Rule 28), la única forma legal de cruzar esa línea.
// ---------------------------------------------------------------------------

const escenaLinea = (t: number, fmt: Formato): Frame => {
  const spec = FORMATOS[fmt];
  const nz = spec.zonaNeutra;
  const rojos = enJuego('rojo');
  // El azul del medio se para más atrás: si no, el que invade se le viene encima.
  const azules = enJuego('azul').map((j, i) => (i === 1 ? { ...j, x: 4 } : j));
  const cruza = rojos[1];
  const sale = rojos[2];
  const sacrifica = rojos[0];
  const blanco = azules[4];

  // Hasta dónde puede llegar el rojo sin quedar out, y dónde está la línea que lo elimina.
  const limiteLegal = nz === null ? -0.55 : -0.35;
  const lineaQueElimina = nz === null ? 0.45 : nz;

  const avanza = tramo(t, 0.8, 2.2);
  const invade = tramo(t, 2.4, 3.3);

  const derrapa = tramo(t, 5.4, 6.6);
  // Queda out al tocar la línea lateral, no cuando termina de salir.
  const TOCA_LATERAL = 6.15;

  // Jugada de sacrificio, solo Cloth: carrera, vuelo cruzando la línea rival, tiro y vuelta.
  const carrera = tramo(t, 9.8, 10.6);
  const vuelo = lineal(t, 10.6, 11.9);
  const regreso = tramo(t, 11.9, 13.2);
  const enElAire = spec.sacrificio && t >= 10.6 && t < 11.9;
  const GESTO: [number, number] = [10.6, 11.6];
  const IMPACTO = 11.75;
  const tiro = tiroDe(GESTO, IMPACTO);

  const xSacrificio = spec.sacrificio
    ? t < 10.6
      ? mezcla(sacrifica.x, 1.5, carrera)
      : t < 11.9
        ? mezcla(1.5, 3.6, vuelo)
        : mezcla(3.6, nz === null ? 1.5 : nz - 0.5, regreso)
    : sacrifica.x;
  // Se corre hacia el centro del ancho antes de saltar: pegado al borde, el salto se confunde
  // con estar fuera de la cancha.
  const zSacrificio = mezcla(sacrifica.z, -1.1, carrera);

  const cruzaAhora = (): JugadorFrame => {
    const x = mezcla(mezcla(cruza.x, limiteLegal, avanza), lineaQueElimina, invade);
    const j = { ...cruza, x, manos: avanza * 0.6, destacado: true };
    return t < 3.3 ? j : eliminar(j, t, 3.3, 0, 2.2);
  };
  const saleAhora = (): JugadorFrame => {
    const j = { ...sale, z: mezcla(sale.z, 5.1, derrapa), destacado: t >= 5.2 };
    return t < TOCA_LATERAL ? j : eliminar(j, t, TOCA_LATERAL, 1, 3);
  };
  // Despega en la zona neutra, tira en el aire, cae en campo rival y, como pegó, puede volver
  // caminando a la zona neutra (Cloth 28.6.1).
  const haceSacrificio = spec.sacrificio && t >= 9.8;
  const saltador: JugadorFrame = haceSacrificio
    ? {
        ...sacrifica,
        x: xSacrificio,
        z: zSacrificio,
        y: enElAire ? campana(vuelo) * 1.1 : 0,
        tiro: tiro.k(t),
        destacado: true,
      }
    : sacrifica;
  // Out recién cuando la pelota le pega, y ya no vuelve: sigue eliminado hasta el final.
  const pegado = haceSacrificio && t >= IMPACTO;
  const blancoAhora = pegado ? eliminar(blanco, t, IMPACTO, 0) : blanco;

  const invasor = cruzaAhora();
  const derrapado = saleAhora();
  const jugadores = [
    ...rojos.map((j) =>
      j.id === cruza.id ? invasor : j.id === sale.id ? derrapado : j.id === sacrifica.id ? saltador : j
    ),
    ...azules.map((j) => (j.id === blanco.id ? blancoAhora : j)),
    ...shaggers(),
  ];

  const pelotas = [pelota('p0', mezcla(-1.4, 1.1, tramo(t, 0.4, 2.2)), 0.8, { duenio: 'libre' })];
  const golpe = { x: blanco.x - 0.45, y: 0.75, z: blanco.z };
  if (haceSacrificio) {
    const suelta = { ...saltador, x: mezcla(1.5, 3.6, lineal(tiro.suelta, 10.6, 11.9)) };
    const enMano = t < tiro.suelta ? saltador : { ...suelta, y: campana(lineal(tiro.suelta, 10.6, 11.9)) * 1.1 };
    const p = tiro.posicion(t, enMano, golpe);
    const caida = lineal(t, IMPACTO, IMPACTO + 0.7);
    pelotas[0] = pegado
      ? pelota('p0', golpe.x - caida * 0.8, golpe.z + caida * 0.9, {
          duenio: 'rojo',
          y: golpe.y * (1 - caida * caida),
          muerta: caida >= 1,
        })
      : pelota('p0', p.x, p.z, { ...p, duenio: 'rojo' });
  }

  let nota: string;
  if (t < 2.3)
    nota =
      nz === null
        ? 'La línea del medio es tu límite. La pelota se busca hasta ahí.'
        : 'La franja del medio es zona neutra: podés entrar.';
  else if (t < 4.3)
    nota = nz === null ? 'Pisarla o cruzarla te elimina.' : 'Te elimina tocar la línea del lado del rival.';
  else if (t < 5.2) nota = 'Quedó out: se va a la cola.';
  else if (t < 7.6) nota = 'Salirte por el costado también te elimina.';
  else if (!spec.sacrificio) nota = 'Única excepción: en la arrancada sí podés pisar el centro.';
  else if (t < 10.1) nota = 'Hay una sola forma de cruzar: la jugada de sacrificio.';
  else if (t < 11.9) nota = 'Cruzás por el aire y tirás antes de caer.';
  else if (t < 14) nota = 'Si le pegás, podés volver. Si errás, quedás out vos.';
  else nota = 'Sólo un jugador por equipo puede hacerla a la vez.';

  const foco = camara(t, [
    [0.3, GENERAL],
    [1.6, { x: 0, z: 0, zoom: 1.45 }],
    [3.9, { x: 0, z: 0, zoom: 1.45 }],
    [5.2, { x: -3.2, z: 2.6, zoom: 1.4 }],
    [7.6, { x: -3.2, z: 2.6, zoom: 1.4 }],
    ...(spec.sacrificio
      ? ([
          [9.6, { x: 2.2, z: 0, zoom: 1.45 }],
          [13.4, { x: 2.2, z: 0, zoom: 1.45 }],
          [14.8, GENERAL],
        ] as [number, Foco][])
      : ([[9.2, GENERAL]] as [number, Foco][])),
  ]);

  return armar({
    jugadores,
    pelotas,
    nota,
    foco,
    efectos: haceSacrificio ? efecto('golpe', t, IMPACTO, golpe.x, 1, golpe.z) : [],
    cartel:
      t >= 3.3 && t < 5
        ? cartelSobre(invasor, 'OUT', 'malo')
        : t >= TOCA_LATERAL && t < 8
          ? cartelSobre(derrapado, 'OUT', 'malo')
          : pegado && t < 13.4
            ? cartelSobre(blancoAhora, 'OUT', 'malo')
            : null,
  });
};

// ---------------------------------------------------------------------------
// Escena 7: los shaggers (ball retrievers)
//
// Cloth Rule 4 y 31 · Foam Rule 4: hasta 3 por equipo, salen de los jugadores que no arrancan
// el set, solo juntan pelotas de afuera de las líneas, no pueden pasar la línea del medio y
// devuelven la pelota detrás de la línea de ataque de su propio equipo.
// ---------------------------------------------------------------------------

const escenaShaggers = (t: number, fmt: Formato): Frame => {
  const spec = FORMATOS[fmt];
  const rojos = enJuego('rojo');
  const azules = enJuego('azul');
  const receptor = rojos[5]; // el más retrasado: está detrás de la línea de ataque

  const sePierde = tramo(t, 0.3, 1.7);
  const vaABuscar = tramo(t, 2.0, 3.6);
  const laTrae = tramo(t, 3.8, 5.6);
  const devuelve = lineal(t, 5.8, 6.8);
  const seAsoma = tramo(t, 7.4, 8.6);
  const retrocede = tramo(t, 9.4, 10.4);

  // Todo el recorrido se mide desde la línea del equipo, no en metros fijos. La de Foam está a
  // 3 m y la de Cloth a 5.5: con valores absolutos el mismo tramo daba 3.2 m en Cloth y 0.7 m en
  // Foam, y encima en Foam la pelota ya caía detrás de la línea, así que el beat no mostraba lo
  // único que tiene que mostrar — cruzarla. Anclado a la línea, el recorrido es idéntico en los
  // dos formatos: la pelota nace 0.9 m delante y se devuelve 0.9 m detrás.
  const L = spec.activacion;
  const xAfuera = -(L - 0.9);
  const xDevolucion = -(L + 0.9);
  const xPuesto = -(L + 2.2);
  // La pelota queda delante de la fila de shaggers, si no el cuerpo del que la lleva la tapa.
  // Tiene que seguir fuera de la línea lateral (-4.5): ahí adentro el shagger no puede tocarla.
  const Z_PELOTA_AFUERA = Z_SHAGGERS + 0.9;

  const shagger = (id: string, x: number, extra: Partial<JugadorFrame> = {}) =>
    jugador(id, 'rojo', x, Z_SHAGGERS, { estado: 'shagger', ...extra });

  const xBuscador =
    t < 2.0 ? xPuesto : t < 3.8 ? mezcla(xPuesto, xAfuera, vaABuscar) : mezcla(xAfuera, xDevolucion, laTrae);

  // El que se asoma a la línea del medio es un shagger AZUL, no uno rojo: del lado rojo el que
  // junta la pelota barre toda la franja entre su puesto y la pelota, y en Foam —donde la línea
  // está a 3 m y entra todo mucho más junto— le pasaría por encima a un compañero parado ahí.
  // El lado azul está libre en los dos formatos, y de paso muestra que la regla vale para todos.
  const xTope = 1.1;
  const xPuestoAsoma = 2.8;
  const xAsoma =
    t < 7.4
      ? xPuestoAsoma
      : t < 9.4
        ? mezcla(xPuestoAsoma, xTope, seAsoma)
        : mezcla(xTope, xPuestoAsoma, retrocede);

  // A dónde mira el que junta la pelota: primero a la pelota (mientras va, la levanta y la
  // lleva) y después al compañero al que se la devuelve. Sin esto queda mirando al otro lado
  // de la cancha con las manos estiradas a la derecha, mientras la pelota le queda de costado.
  const xEntrega = receptor.x + 0.6;
  const zEntrega = receptor.z - 0.5;
  const rumboBuscador =
    t < 2.0 || t >= 6.8
      ? undefined
      : t < 5.8
        ? Math.atan2((t < 3.8 ? xAfuera : xBuscador) - xBuscador, Z_PELOTA_AFUERA - Z_SHAGGERS)
        : Math.atan2(xEntrega - xDevolucion, zEntrega - Z_SHAGGERS);

  // Estira a agarrarla, la lleva contra el cuerpo, y vuelve a estirar para devolverla.
  const manosBuscador = t < 3.4 || t >= 6.8 ? 0 : t < 4.2 || t >= 5.8 ? 0.85 : 0.5;

  const jugadores = [
    ...rojos,
    ...azules,
    // Los otros dos rojos esperan juntos junto al banco, fuera del camino del que trabaja. El
    // puesto va anclado a la línea igual que todo lo demás, y el segundo va medio metro más
    // atrás para que se lean como dos y no como uno.
    shagger('sr0', xPuesto - 1.2),
    shagger('sr1', xPuesto - 1.2, { z: Z_SHAGGERS - 1.0 }),
    shagger('sr2', xBuscador, { manos: manosBuscador, rumbo: rumboBuscador, destacado: t >= 1.9 && t < 6.8 }),
    // Sin `rumbo`: el azul ya mira hacia -X por defecto, que es justo hacia el centro.
    jugador('sa0', 'azul', xAsoma, Z_SHAGGERS, { estado: 'shagger', manos: 0, destacado: t >= 7.4 }),
    ...[5.0, 7.4].map((x, i) => jugador(`sa${i + 1}`, 'azul', x, Z_SHAGGERS, { estado: 'shagger' })),
  ];

  // La pelota: sale de la cancha, la junta el shagger, y vuelve a un compañero habilitado.
  let p: PelotaFrame;
  if (t < 1.7) {
    p = pelota('p0', mezcla(-2.6, xAfuera, sePierde), mezcla(-1.8, Z_PELOTA_AFUERA, sePierde), { duenio: 'rojo' });
  } else if (t < 3.8) {
    // Sin `muerta`: afuera y en manos del shagger la pelota sigue en posesión del equipo, y
    // gris sobre el fondo blanco se perdía de vista justo en la parte que hay que seguir.
    p = pelota('p0', xAfuera, Z_PELOTA_AFUERA, { duenio: 'rojo' });
  } else if (t < 5.8) {
    p = pelota('p0', xBuscador, Z_PELOTA_AFUERA, { duenio: 'rojo', y: 0.5 * tramo(t, 3.8, 4.1) });
  } else {
    // Cae al costado del receptor, no encima: si comparten posición la pelota queda tapada.
    p =
      t < 6.8
        ? pelota('p0', mezcla(xDevolucion, xEntrega, devuelve), mezcla(Z_PELOTA_AFUERA, zEntrega, devuelve), {
            duenio: 'rojo',
            y: 0.5 * (1 - devuelve) + campana(devuelve) * 0.8,
            volando: true,
          })
        : pelota('p0', xEntrega, zEntrega, { duenio: 'rojo' });
  }

  let nota: string;
  if (t < 1.9) nota = 'Cada equipo tiene hasta 3 shaggers.';
  else if (t < 3.8) nota = 'Buscan las pelotas que salen, sin entrar.';
  else if (t < 5.8) nota = `La traen hasta detrás de su ${spec.nombreLinea}.`;
  else if (t < 7.4) nota = 'Y se la pasan a un compañero o la apoyan ahí.';
  else if (t < 9.4) nota = 'No pasan la línea del medio: juntan de su mitad.';
  else nota = 'No pisan las líneas ni tocan una pelota viva.';

  const foco = camara(t, [
    [0.2, GENERAL],
    [2.0, { x: xPuesto + 1.2, z: -3, zoom: 1.45 }],
    [6.9, { x: xPuesto + 1.2, z: -3, zoom: 1.45 }],
    [8.0, { x: 1.2, z: -3, zoom: 1.45 }],
    [9.6, { x: 1.2, z: -3, zoom: 1.45 }],
    [10.8, GENERAL],
  ]);

  return armar({ jugadores, pelotas: [p], nota, foco });
};

// ---------------------------------------------------------------------------
// Escena 8: cómo se gana
// ---------------------------------------------------------------------------

const escenaGana = (t: number, fmt: Formato): Frame => {
  const spec = FORMATOS[fmt];
  const CORTE = 7.4;
  const fundido = 1 - clamp01(Math.abs(t - CORTE) / 0.35);
  // Sin shaggers: acá importan cuántos quedan de cada lado y el reloj.
  const rojos = enJuego('rojo');
  const azules = enJuego('azul');
  const festejo = (i: number, desde: number) => (t >= desde ? Math.abs(Math.sin((t - desde) * 5 + i)) * 0.45 : 0);

  // Primera situación: al azul le quedan tres y el rojo los saca de a uno. La primera nota
  // anuncia cuántas vías hay, porque si no se lee como si fuera la única, y en Cloth no lo es.
  if (t < CORTE) {
    const tiros = [
      { de: 1, a: 0, desde: 0.6, pega: 1.9 },
      { de: 2, a: 2, desde: 2.0, pega: 3.3 },
      { de: 0, a: 1, desde: 3.4, pega: 4.7 },
    ];
    const GANA = 4.9;
    const enCancha = azules.slice(0, 3);
    const objetivos = enCancha.map((j, i) => {
      const n = tiros.findIndex((x) => x.a === i);
      return t >= tiros[n].pega ? eliminar(j, t, tiros[n].pega, 3 + n, 2.4) : j;
    });
    const tiradores = rojos.slice(0, 5).map((j, i) => {
      const suyo = tiros.find((x) => x.de === i);
      return {
        ...j,
        y: festejo(i, GANA),
        manos: 0,
        tiro: suyo ? lineal(t, suyo.desde, suyo.desde + 1.4) : undefined,
        destacado: !!suyo && t >= suyo.desde && t < suyo.pega,
      };
    });
    const pelotas = tiros.map((x, n) => {
      const blanco = enCancha[x.a];
      const golpe = { x: blanco.x - 0.45, y: 0.75, z: blanco.z };
      const caida = lineal(t, x.pega, x.pega + 0.7);
      if (t >= x.pega)
        return pelota(`p${n}`, golpe.x - caida * 0.7, golpe.z + caida * 0.9, {
          y: golpe.y * (1 - caida * caida),
          duenio: 'rojo',
          muerta: caida >= 1,
        });
      const p = tiroDe([x.desde, x.desde + 1.4], x.pega).posicion(t, { ...rojos[x.de] }, golpe);
      return pelota(`p${n}`, p.x, p.z, { ...p, duenio: 'rojo' });
    });
    const ultimo = [...tiros].reverse().find((x) => t >= x.pega);

    return armar({
      jugadores: [
        ...tiradores,
        jugador('rojo5', 'rojo', puestoCola('rojo', 0).x, Z_COLA, { estado: 'eliminado' }),
        ...objetivos,
        ...azules.slice(3).map((j, i) => ({ ...j, ...puestoCola('azul', i), estado: 'eliminado' as const })),
      ],
      pelotas,
      nota:
        t < GANA
          ? spec.ganaPorTiempo
            ? 'Hay dos formas de ganar el set. Una: dejar al rival sin nadie en cancha.'
            : 'La única forma de ganar el set es dejar al rival sin nadie en cancha.'
          : 'Set para el rojo: al azul no le queda nadie.',
      foco: camara(t, [
        [0, GENERAL],
        [1.2, { x: 0.4, z: 0.3, zoom: 1.25 }],
        [4.9, { x: 0.4, z: 0.3, zoom: 1.25 }],
        [6.2, GENERAL],
      ]),
      efectos: tiros.flatMap((x) =>
        efecto('golpe', t, x.pega, enCancha[x.a].x - 0.45, 1, enCancha[x.a].z)
      ),
      cartel:
        t >= GANA
          ? { texto: 'SET PARA EL ROJO', tono: 'bueno', x: 0, y: 1, z: 0 }
          : ultimo && t < ultimo.pega + 1
            ? cartelSobre(objetivos[ultimo.a], 'OUT', 'malo')
            : null,
      marcador: {
        rojo: 5,
        azul: objetivos.filter((j) => j.estado === 'vivo').length,
        reloj: `1:${String(24 - Math.floor(Math.min(t, GANA))).padStart(2, '0')}`,
      },
      fundido,
    });
  }

  // Segunda situación: 4 contra 2 y el reloj llegando a cero. Acá los formatos se separan: Cloth
  // define por jugadores en cancha (10.2.1); Foam nunca define por tiempo: sigue sin bloqueos
  // hasta que un equipo se quede sin nadie (28).
  const SUENA = 11.4;
  const PEGA = 14.6;
  const gana = spec.ganaPorTiempo && t >= SUENA;
  const tiro = tiroDe([12.8, 14.3], PEGA);
  const sinBloqueo = !spec.ganaPorTiempo;
  const cae = sinBloqueo && t >= PEGA;
  const sostiene = 0.5 + 0.45 * (sinBloqueo ? tramo(t, 13.6, 14.3) : 0);
  const manos = manosAdelante(sostiene);
  const portador: JugadorFrame = { ...rojos[1], manos: sostiene, destacado: sinBloqueo && t >= 13.6 };
  const portadorAhora = cae ? eliminar(portador, t, PEGA, 2) : { ...portador, y: gana ? festejo(1, SUENA) : 0 };
  const azulTira: JugadorFrame = {
    ...azules[1],
    tiro: sinBloqueo ? tiro.k(t) : undefined,
    destacado: sinBloqueo && t >= 12.6 && t < 13.8,
  };

  const jugadores = [
    ...rojos
      .slice(0, 4)
      .map((j, i) => (i === 1 ? portadorAhora : { ...j, y: gana ? festejo(i, SUENA) : 0 })),
    ...rojos.slice(4).map((j, i) => ({ ...j, ...puestoCola('rojo', i), estado: 'eliminado' as const })),
    azules[0],
    azulTira,
    ...azules.slice(2).map((j, i) => ({ ...j, ...puestoCola('azul', i), estado: 'eliminado' as const })),
  ];

  const caida = lineal(t, PEGA, PEGA + 0.7);
  const pelotas = [
    pelota('p0', portador.x + manos.frente, portador.z + caida * 0.5, {
      y: cae ? manos.y * (1 - caida * caida) : manos.y + (gana ? festejo(1, SUENA) : 0),
      duenio: 'rojo',
    }),
  ];
  const choque = { x: portador.x + manosAdelante(0.95).frente + 0.55, y: manosAdelante(0.95).y, z: portador.z };
  if (sinBloqueo) {
    const p = tiro.posicion(t, azulTira, choque);
    pelotas.push(
      cae
        ? pelota('p1', choque.x + caida * 0.9, choque.z - caida, {
            y: choque.y * (1 - caida * caida),
            duenio: 'azul',
            muerta: caida >= 1,
          })
        : pelota('p1', p.x, p.z, { ...p, duenio: 'azul' })
    );
  }

  const nota = spec.ganaPorTiempo
    ? t < SUENA
      ? 'La otra: que se cumplan los 3 minutos y tengas más jugadores en cancha.'
      : t < 14
        ? '4 contra 2 cuando suena: el set es del rojo.'
        : 'Si quedan iguales es empate. Ganar da 2 puntos; empatar, 1 para cada uno.'
    : t < SUENA
      ? 'En Foam tener más jugadores no alcanza: el set no se gana por tiempo.'
      : t < 13.4
        ? 'A los 3 minutos se canta "No-Blocking" y se sigue.'
        : 'La pelota en la mano ya no te cubre: si le pegan y nadie la ataja, quedás out.';

  return armar({
    jugadores,
    pelotas,
    nota,
    foco: spec.ganaPorTiempo
      ? GENERAL
      : camara(t, [
          [12.0, GENERAL],
          [13.2, { x: -0.2, z: 0, zoom: 1.45 }],
          [15.8, { x: -0.2, z: 0, zoom: 1.45 }],
          [16.9, GENERAL],
        ]),
    efectos: sinBloqueo ? efecto('golpe', t, PEGA, choque.x - 0.25, 1.2, choque.z) : [],
    cartel: gana
      ? { texto: t < 14 ? 'SET PARA EL ROJO' : 'IGUALES = EMPATE', tono: t < 14 ? 'bueno' : 'neutro', x: 0, y: 1, z: 0 }
      : cae && t < 16.6
        ? cartelSobre(portadorAhora, 'OUT', 'malo')
        : sinBloqueo && t >= SUENA && t < 12.9
          ? { texto: 'NO-BLOCKING', tono: 'neutro', x: 0, y: 1, z: 0 }
          : null,
    marcador: {
      rojo: cae ? 3 : 4,
      azul: 2,
      reloj: `0:0${Math.max(0, Math.ceil(SUENA - t))}`,
    },
    fundido,
  });
};

// ---------------------------------------------------------------------------

/** `decision` sólo cuenta en la atajada; null = todavía no eligió. */
export const calcularFrame = (
  mode: CourtMode,
  t: number,
  fmt: Formato,
  decision: Decision | null = 'atajar'
): Frame => {
  switch (mode) {
    case 'posiciones':
      return escenaPosiciones(t, fmt);
    case 'apertura':
      return escenaApertura(t, fmt);
    case 'lanzamiento':
      return escenaLanzamiento(t, fmt);
    case 'catch':
      return escenaCatch(t, decision);
    case 'bloqueo':
      return escenaBloqueo(t, fmt);
    case 'linea':
      return escenaLinea(t, fmt);
    case 'shaggers':
      return escenaShaggers(t, fmt);
    case 'gana':
      return escenaGana(t, fmt);
    default:
      return escenaPosiciones(t, fmt);
  }
};

/** Cuántos slots tiene que reservar la escena 3D para no crear/destruir mallas por frame. */
export const MAX_JUGADORES = 18;
export const MAX_PELOTAS = 6;
