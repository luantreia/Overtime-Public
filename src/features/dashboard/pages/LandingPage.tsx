import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { CompetenciaService, type Competencia } from '../../competencias/services/competenciaService';
import { RankedService } from '../../competencias/services/rankedService';
import { EquipoService, type Equipo } from '../../equipos/services/equipoService';
import { fetchWithAuth } from '../../../utils/apiClient';
import { grilla, type CanalTv, type VideoTv, type VivoTv } from '../../tv/programacion';
import InstalarAppModal from '../../../shared/components/InstalarAppModal/InstalarAppModal';

/**
 * Home como hub de los pilares: 1. League of Dodgeball · 2. Competencias · 3. Overtime TV.
 *
 * Celular: cada pilar es título + bajada completa sobre un fondo "épico" (sin listas apretadas).
 * Tablet/escritorio (md+): 3 columnas a todo el alto con datos que ocupan el lugar que haya:
 *   - LoD: ranking que rota entre ámbitos (Foam/Cloth · Libre · Global), tantos jugadores como
 *     entren y "+N jugadores más".
 *   - Competencias: grilla de competencias recomendadas (en curso primero).
 *   - TV: lo que está al aire (vivo resaltado) y la lista de canales.
 * Pilar 4 (guía del ecosistema por rol) pendiente: ver docs/home-pilar-ecosistema.md.
 */

const esStandalone = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)')?.matches || (window.navigator as any).standalone === true;

const sinMovimiento = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || (navigator as any).connection?.saveData === true;

/** Cuántos ítems de alto `alto` (+ `gap`) entran en el elemento: para mostrar "lo que entre". */
const useCaben = (alto: number, gap = 4) => {
  const ref = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setN(Math.max(0, Math.floor((el.clientHeight + gap) / (alto + gap))));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [alto, gap]);
  return { ref, n };
};

// ── Tarjeta de pilar ────────────────────────────────────────────────────────
const Flecha = ({ label }: { label: string }) => (
  <span
    className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-white text-slate-900 shadow-md transition group-hover:translate-x-0.5 group-hover:bg-slate-100"
    aria-hidden="true"
    title={label}
  >
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2.5} className="h-5 w-5">
      <path d="M4 10h11M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </span>
);

const Pilar = ({
  to, numero, titulo, bajada, fondo, fondoMovil, enlaces = [], children,
}: {
  to: string; numero: string; titulo: string; bajada: string; fondo: string;
  /** Capa decorativa de fondo (imagen, video); sólo en celular. */
  fondoMovil?: React.ReactNode;
  enlaces?: { to: string; label: string }[];
  children?: React.ReactNode;
}) => (
  <article
    className={`group relative isolate flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl p-4 text-white shadow-sm ring-1 ring-black/5 transition focus-within:ring-4 focus-within:ring-brand-400 hover:shadow-xl md:p-5 ${fondo}`}
  >
    {fondoMovil && <div className="absolute inset-0 -z-10 md:hidden" aria-hidden="true">{fondoMovil}</div>}
    <span className="pointer-events-none absolute -right-2 -top-6 -z-10 select-none text-8xl font-black text-white/10" aria-hidden="true">{numero}</span>

    {/* Celular: centrado vertical y nada más que título + bajada + flecha. */}
    <div className="my-auto flex items-center gap-3 md:my-0 md:items-start">
      <div className="min-w-0 flex-1">
        {/* "Stretched link": el título cubre toda la tarjeta; los enlaces internos van con z-10. */}
        <h2 className="text-2xl font-black leading-tight tracking-tight drop-shadow">
          <Link to={to} className="after:absolute after:inset-0 after:content-[''] focus:outline-none">{titulo}</Link>
        </h2>
        <p className="mt-1 text-sm leading-snug text-white/90 drop-shadow">{bajada}</p>
      </div>
      <Flecha label={`Ir a ${titulo}`} />
    </div>

    {children && <div className="mt-4 hidden min-h-0 flex-1 flex-col md:flex">{children}</div>}

    {enlaces.length > 0 && (
      <nav aria-label={`Más de ${titulo}`} className="relative z-10 mt-3 hidden flex-wrap gap-x-4 gap-y-1 border-t border-white/15 pt-3 text-xs font-semibold lg:flex">
        {enlaces.map((e) => (
          <Link key={e.to} to={e.to} className="text-white/85 underline-offset-2 hover:text-white hover:underline">{e.label} →</Link>
        ))}
      </nav>
    )}
  </article>
);

const Cargando = () => (
  <div className="space-y-1.5" aria-hidden="true">
    {[0, 1, 2, 3].map((i) => <div key={i} className="h-6 animate-pulse rounded bg-white/15" />)}
  </div>
);
const Vacio = ({ texto }: { texto: string }) => <p className="text-sm text-white/85">{texto}</p>;

// ── 1. LoD: ranking que rota de ámbito ──────────────────────────────────────
/**
 * Ámbitos que rota la tarjeta. Hoy sólo existe la categoría Libre; cuando haya Masculino/Femenino/
 * Mixto, y rankings por competencia o temporada, se agregan acá (con `competition`/`season`).
 */
const AMBITOS = [
  { modalidad: 'Foam', categoria: 'Libre', alcance: 'Global' },
  { modalidad: 'Cloth', categoria: 'Libre', alcance: 'Global' },
] as const;
const ROTACION_MS = 9000;
const FILA_RANKING = 30;

const RankingRotativo = () => {
  const [idx, setIdx] = useState(0);
  const [pausado, setPausado] = useState(false);
  useEffect(() => {
    if (sinMovimiento() || pausado || AMBITOS.length < 2) return;
    const t = window.setInterval(() => setIdx((i) => (i + 1) % AMBITOS.length), ROTACION_MS);
    return () => window.clearInterval(t);
  }, [pausado]);

  const ambito = AMBITOS[idx];
  const { data = [], isLoading } = useQuery({
    queryKey: ['home-ranking', ambito.modalidad, ambito.categoria],
    queryFn: () => RankedService.getLeaderboard({ modalidad: ambito.modalidad, categoria: ambito.categoria, limit: 100 }).then((r) => r.items ?? []),
    staleTime: 1000 * 60 * 10,
  });
  const { ref, n } = useCaben(FILA_RANKING);
  const hayMas = data.length > n;
  const visibles = data.slice(0, hayMas ? Math.max(0, n - 1) : n);
  const href = `/ranking?modalidad=${ambito.modalidad}&categoria=${ambito.categoria}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col" onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)}>
      <div className="relative z-10 mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-white/90" aria-live="polite">
          {ambito.modalidad} · {ambito.categoria} · {ambito.alcance}
        </p>
        <div className="flex gap-1" role="group" aria-label="Ámbito del ranking">
          {AMBITOS.map((a, i) => (
            <button
              key={a.modalidad + a.categoria}
              type="button"
              onClick={() => setIdx(i)}
              aria-pressed={i === idx}
              aria-label={`${a.modalidad} ${a.categoria}`}
              className={`h-2 rounded-full transition-all ${i === idx ? 'w-5 bg-white' : 'w-2 bg-white/40 hover:bg-white/70'}`}
            />
          ))}
        </div>
      </div>
      <div ref={ref} className="min-h-0 flex-1 overflow-hidden">
        {isLoading ? <Cargando /> : data.length === 0 ? <Vacio texto={`Todavía no hay jugadores rankeados en ${ambito.modalidad}.`} /> : (
          <ol className="space-y-1 text-sm">
            {visibles.map((it, i) => (
              <li key={it.playerId} className="flex h-[26px] items-center gap-2 rounded-lg bg-white/10 px-2">
                <span className="w-6 font-black tabular-nums text-white/80">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{it.playerName || 'Jugador'}</span>
                <span className="font-black tabular-nums">{Math.round(it.rating)}</span>
              </li>
            ))}
            {hayMas && (
              <li className="relative z-10">
                <Link to={href} className="flex h-[26px] items-center justify-center rounded-lg border border-dashed border-white/30 text-xs font-bold text-white/90 hover:bg-white/10">
                  +{data.length - visibles.length}{data.length >= 100 ? '+' : ''} jugadores más
                </Link>
              </li>
            )}
          </ol>
        )}
      </div>
    </div>
  );
};

/**
 * Carrusel de competencias ranked dentro de LoD, en movimiento constante (cinta infinita: la lista
 * va duplicada y al pasar la mitad se reinicia sin salto).
 * - Arrastrar con el mouse o el dedo la mueve para adelante o para atrás.
 * - Al soltar, conserva el impulso del gesto (rápido, lento, o en reversa) y vuelve de a poco a la
 *   velocidad de crucero.
 * - Un arrastre no cuenta como click: sólo un toque sin mover abre la competencia.
 * - Con "reducir movimiento" la velocidad de crucero es 0 (sólo se mueve si la arrastrás).
 */
const VELOCIDAD_CRUCERO = 28; // px/s
const RECUPERACION = 1.2; // cuán rápido vuelve el impulso a la velocidad de crucero (1/s)
const UMBRAL_ARRASTRE = 5; // px: menos que esto es un click

const CarruselRanked = ({ competencias }: { competencias: Competencia[] }) => {
  const pistaRef = useRef<HTMLUListElement>(null);
  const fis = useRef({ pos: 0, vel: VELOCIDAD_CRUCERO, arrastrando: false, x: 0, t: 0, movido: 0 });
  const cinta = competencias.length > 3;

  useEffect(() => {
    const pista = pistaRef.current;
    if (!pista || !cinta) return;
    const crucero = sinMovimiento() ? 0 : VELOCIDAD_CRUCERO;
    const f = fis.current;
    f.vel = crucero;
    let raf = 0;
    let antes = performance.now();
    const paso = (ahora: number) => {
      const dt = Math.min(0.05, (ahora - antes) / 1000);
      antes = ahora;
      if (!f.arrastrando) {
        f.vel += (crucero - f.vel) * Math.min(1, dt * RECUPERACION);
        f.pos += f.vel * dt;
      }
      // Donde empieza la copia = largo exacto de una vuelta (incluye los gaps).
      const mitad = (pista.children[competencias.length] as HTMLElement | undefined)?.offsetLeft ?? 0;
      if (mitad > 0) f.pos = ((f.pos % mitad) + mitad) % mitad;
      pista.style.transform = `translate3d(${-f.pos}px,0,0)`;
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [cinta, competencias.length]);

  const alApretar = (e: React.PointerEvent) => {
    const f = fis.current;
    f.arrastrando = true;
    f.x = e.clientX;
    f.t = performance.now();
    f.movido = 0;
    f.vel = 0;
  };
  const alMover = (e: React.PointerEvent) => {
    const f = fis.current;
    if (!f.arrastrando) return;
    const ahora = performance.now();
    const dx = e.clientX - f.x;
    const dt = Math.max(1, ahora - f.t) / 1000;
    f.pos -= dx;
    // Velocidad del gesto, suavizada para que un último movimiento brusco no la dispare.
    f.vel = f.vel * 0.6 + (-dx / dt) * 0.4;
    f.movido += Math.abs(dx);
    // La captura recién cuando es un arrastre: capturar al apretar le robaría el click al link.
    const el = e.currentTarget as HTMLElement;
    if (f.movido > UMBRAL_ARRASTRE && !el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
    f.x = e.clientX;
    f.t = ahora;
  };
  const alSoltar = () => {
    const f = fis.current;
    f.arrastrando = false;
    // Si hace rato que no se movía el dedo, no hay impulso.
    if (performance.now() - f.t > 120) f.vel = 0;
    f.vel = Math.max(-2500, Math.min(2500, f.vel));
  };

  if (competencias.length === 0) return null;
  const lista = cinta ? [...competencias, ...competencias] : competencias;
  return (
    <section aria-label="Competencias ranked" className="relative z-10 mt-3 border-t border-white/15 pt-3">
      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/90">
        Competencias ranked <span className="font-semibold text-white/80">· {competencias.length}</span>
        {cinta && <span className="ml-1 font-normal normal-case tracking-normal text-white/80">— arrastrá para moverlas</span>}
      </p>
      <div
        className={`overflow-hidden ${cinta ? 'cursor-grab touch-pan-y select-none active:cursor-grabbing' : ''}`}
        onPointerDown={cinta ? alApretar : undefined}
        onPointerMove={cinta ? alMover : undefined}
        onPointerUp={cinta ? alSoltar : undefined}
        onPointerCancel={cinta ? alSoltar : undefined}
        // Un arrastre no es un click: se cancela la navegación del link.
        onClickCapture={(e) => { if (fis.current.movido > UMBRAL_ARRASTRE) { e.preventDefault(); e.stopPropagation(); } }}
        onDragStart={(e) => e.preventDefault()}
      >
      <ul ref={pistaRef} className="flex gap-2 pb-1 will-change-transform">
        {lista.map((c, i) => {
          const img: string | undefined = c.foto || c.imagen || c.organizacion?.logo;
          const copia = i >= competencias.length;
          return (
            <li key={`${c.id}-${i}`} className="w-[calc((100%-1rem)/3)] flex-shrink-0" aria-hidden={copia || undefined}>
              <Link
                to={`/competencias/${c.id}`}
                tabIndex={copia ? -1 : undefined}
                draggable={false}
                className="flex h-full flex-col items-center gap-1 rounded-xl bg-white/10 p-2 text-center transition-colors hover:bg-white/20"
              >
                {img ? (
                  <img src={img} alt="" draggable={false} className="h-9 w-9 rounded-lg bg-white object-cover" loading="lazy" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/20 text-2xs font-black" aria-hidden="true">
                    {(c.nombre || '?').slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span className="line-clamp-2 text-2xs font-bold leading-tight">{c.nombre}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      </div>
    </section>
  );
};

// ── Fondo de celular de LoD: tabla que se juega sola ────────────────────────
/**
 * Tabla de posiciones tenue que "se juega": cada pocos segundos dos filas se enfrentan, la que gana
 * suma puntos (+N en verde) y la otra los resta (−N en rojo), y las filas se reordenan con una
 * transición. Es decorativa: filas anónimas (sin nombres) y puntajes simulados, para no mostrar
 * datos falsos de jugadores reales. Con "reducir movimiento" queda quieta.
 */
type FilaSim = { id: number; rating: number };
const ALTO_FILA_SIM = 34; // px: h-7 (28) + gap 6
const INICIAL_SIM: FilaSim[] = [1640, 1585, 1540, 1502, 1470, 1431].map((rating, id) => ({ id, rating }));

const FondoRankingVivo = () => {
  const [filas, setFilas] = useState(INICIAL_SIM);
  const [duelo, setDuelo] = useState<{ gana: number; pierde: number; delta: number } | null>(null);
  const filasRef = useRef(filas);
  filasRef.current = filas;

  useEffect(() => {
    if (sinMovimiento()) return;
    const t = window.setInterval(() => {
      // El azar se resuelve acá (no dentro de un updater de setState, que React puede correr dos veces).
      const prev = filasRef.current;
      const a = Math.floor(Math.random() * prev.length);
      let b = Math.floor(Math.random() * (prev.length - 1));
      if (b >= a) b++;
      const [gana, pierde] = Math.random() < 0.5 ? [prev[a], prev[b]] : [prev[b], prev[a]];
      // Ganarle a alguien de más rating da más puntos: así hay subidas grandes y la tabla se mueve.
      const delta = Math.round(10 + Math.random() * 22 + Math.max(0, pierde.rating - gana.rating) / 12);
      setDuelo({ gana: gana.id, pierde: pierde.id, delta });
      setFilas(
        prev
          .map((f) => (f.id === gana.id ? { ...f, rating: f.rating + delta } : f.id === pierde.id ? { ...f, rating: f.rating - delta } : f))
          .sort((x, y) => y.rating - x.rating)
      );
    }, 2600);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="absolute inset-y-0 right-0 flex w-3/5 items-center pr-3 [mask-image:linear-gradient(to_bottom,black_45%,transparent)]">
      <div className="relative w-full" style={{ height: filas.length * ALTO_FILA_SIM }}>
        {filas.map((f, pos) => {
          const gano = duelo?.gana === f.id;
          const perdio = duelo?.pierde === f.id;
          return (
            <div
              key={f.id}
              className={`absolute inset-x-0 flex h-7 items-center gap-2 rounded-md px-2 transition-all duration-700 ease-out ${
                gano ? 'bg-emerald-400/20' : perdio ? 'bg-rose-400/15' : 'bg-white/[0.07]'
              }`}
              style={{ top: pos * ALTO_FILA_SIM }}
            >
              <span className={`w-5 text-lg font-black tabular-nums ${pos === 0 ? 'text-amber-300/50' : 'text-white/25'}`}>{pos + 1}</span>
              <span className="h-2 flex-1 rounded-full bg-white/10" style={{ maxWidth: `${85 - f.id * 8}%` }} />
              <span className="w-10 text-right text-xs font-black tabular-nums text-white/30">{f.rating}</span>
              <span
                className={`w-9 text-right text-xs font-black tabular-nums transition-opacity duration-700 ${
                  gano ? 'text-emerald-300/80 opacity-100' : perdio ? 'text-rose-300/80 opacity-100' : 'opacity-0'
                }`}
              >
                {gano ? `+${duelo!.delta}` : perdio ? `−${duelo!.delta}` : ''}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ── Fondos de celular de Competencias ───────────────────────────────────────
/** Llave de torneo estilizada: cruces → campeón, con la copa al final. */
const FondoLlave = () => (
  <>
    <div className="absolute -left-10 -top-10 h-48 w-48 rounded-full bg-lime-300/20 blur-3xl" />
    <div className="absolute -bottom-12 right-0 h-56 w-56 rounded-full bg-cyan-400/20 blur-3xl" />
    <svg viewBox="0 0 220 160" className="absolute -right-6 top-1/2 h-[120%] -translate-y-1/2 text-white/15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
      <path d="M10 10 H50 V25 M10 40 H50 V25 H90" />
      <path d="M10 70 H50 V85 M10 100 H50 V85 H90" />
      <path d="M10 120 H50 V135 M10 150 H50 V135 H90" />
      <path d="M90 25 V55 H130 M90 85 V55" />
      <path d="M90 135 V105 H130" />
      <path d="M130 55 V80 H170 M130 105 V80" />
      <path d="M170 80 H180" />
      <g transform="translate(181 62) scale(1.5)" fill="currentColor" stroke="none" className="text-white/40">
        <path d="M7 3h10v2h3v3a5 5 0 0 1-4.1 4.9A5 5 0 0 1 13 15.9V18h3v3H8v-3h3v-2.1A5 5 0 0 1 8.1 12.9 5 5 0 0 1 4 8V5h3V3Zm0 4H6v1a3 3 0 0 0 1 2.2V7Zm10 0v3.2A3 3 0 0 0 18 8V7h-1Z" />
      </g>
    </svg>
  </>
);

/**
 * Mosaico de logos: competencias, organizaciones y escudos de equipos mezclados (intercalados para
 * que no queden bloques de un mismo tipo), chicos, en blanco y negro y casi transparentes, en una
 * grilla inclinada que se desvanece hacia el texto. Si no hay logos cargados, cae a la llave.
 */
const unicos = (urls: (string | undefined)[]) => Array.from(new Set(urls.filter((u): u is string => Boolean(u))));
const intercalar = (...listas: string[][]) => {
  const out: string[] = [];
  for (let i = 0; i < Math.max(0, ...listas.map((l) => l.length)); i++) {
    for (const l of listas) if (l[i]) out.push(l[i]);
  }
  return Array.from(new Set(out));
};

const FondoMosaico = ({ competencias, equipos }: { competencias: Competencia[]; equipos: Equipo[] }) => {
  const enCursoPrimero = [...competencias].sort((a, b) => Number(b.estado === 'en_curso') - Number(a.estado === 'en_curso'));
  const logos = intercalar(
    unicos(enCursoPrimero.map((c) => c.foto || c.imagen)),
    unicos(enCursoPrimero.map((c) => c.organizacion?.logo)),
    unicos(equipos.map((e) => e.escudo)),
  );
  // 6 columnas independientes, cada una con su velocidad, sentido y desfase: la cinta de cada
  // columna va duplicada y se mueve media altura, así vuelve al inicio sin salto. El ángulo del
  // conjunto oscila despacio entre -16° y -6°. Con "reducir movimiento", todo quieto.
  const COLUMNAS = [
    { dur: 38, inversa: false, desfase: 0 },
    { dur: 56, inversa: true, desfase: -12 },
    { dur: 44, inversa: false, desfase: -30 },
    { dur: 64, inversa: true, desfase: -5 },
    { dur: 41, inversa: false, desfase: -20 },
    { dur: 52, inversa: true, desfase: -40 },
  ];
  // Sin repetidos a la vista: cada logo pertenece a UNA sola columna (reparto en ronda) y cada
  // columna necesita al menos MIN_POR_COLUMNA logos distintos, más de los que entran a la vista a la
  // vez, para que su propia vuelta no muestre el mismo logo dos veces. Con pocos logos se usan menos
  // columnas (más anchas); con menos de dos columnas posibles, la llave.
  const MIN_POR_COLUMNA = 5;
  const n = Math.min(COLUMNAS.length, Math.floor(logos.length / MIN_POR_COLUMNA));
  if (n < 2) return <FondoLlave />;
  const columnas = Array.from({ length: n }, (_, c) => {
    const col = logos.filter((_, i) => i % n === c);
    return [...col, ...col];
  });
  return (
    <>
      <style>{`
        @keyframes mosaico-subir { from { transform: translate3d(0,0,0); } to { transform: translate3d(0,-50%,0); } }
        @keyframes mosaico-girar { from { transform: rotate(-16deg) scale(1.15); } to { transform: rotate(-6deg) scale(1.15); } }
        .mosaico-giro { animation: mosaico-girar 14s ease-in-out infinite alternate; }
        .mosaico-cinta { animation-name: mosaico-subir; animation-timing-function: linear; animation-iteration-count: infinite; }
        @media (prefers-reduced-motion: reduce) { .mosaico-giro, .mosaico-cinta { animation: none; } }
      `}</style>
      <div className="absolute -inset-16 opacity-25 [mask-image:linear-gradient(to_left,black_30%,transparent_85%)]">
        <div className="mosaico-giro flex h-full w-full gap-3" style={{ transform: 'rotate(-12deg) scale(1.15)' }}>
          {columnas.map((col, c) => (
            <div key={c} className="min-w-0 flex-1 overflow-visible">
              <div
                className="mosaico-cinta flex flex-col gap-3 pb-3 will-change-transform"
                style={{
                  animationDuration: `${COLUMNAS[c].dur}s`,
                  animationDirection: COLUMNAS[c].inversa ? 'reverse' : 'normal',
                  animationDelay: `${COLUMNAS[c].desfase}s`,
                }}
              >
                {col.map((src, i) => (
                  <img key={i} src={src} alt="" loading="lazy" className="aspect-square w-full rounded-xl bg-white object-cover grayscale" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-teal-950/70 via-emerald-900/30 to-transparent" />
    </>
  );
};

// ── 2. Competencias recomendadas ────────────────────────────────────────────
const ORDEN_ESTADO: Record<string, number> = { en_curso: 0, proximamente: 1, programada: 1, finalizada: 2 };
const FILA_COMP = 64;

const CompetenciasGrid = ({ competencias, isLoading }: { competencias: Competencia[]; isLoading: boolean }) => {
  const { ref, n } = useCaben(FILA_COMP, 8);
  // Las ranked se muestran en el carrusel de League of Dodgeball, no acá.
  const recomendadas = [...competencias]
    .filter((c) => c.estado !== 'cancelada' && !c.rankedEnabled)
    .sort((a, b) => (ORDEN_ESTADO[a.estado || ''] ?? 9) - (ORDEN_ESTADO[b.estado || ''] ?? 9))
    .slice(0, n * 2);
  const enCurso = competencias.filter((c) => c.estado === 'en_curso' && !c.rankedEnabled).length;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/90">
        {enCurso > 0 ? `${enCurso} en curso · recomendadas` : 'Recomendadas'}
      </p>
      <div ref={ref} className="min-h-0 flex-1 overflow-hidden">
        {isLoading ? <Cargando /> : recomendadas.length === 0 ? <Vacio texto="No hay competencias cargadas todavía." /> : (
          <ul className="grid grid-cols-2 gap-2">
            {recomendadas.map((c) => {
              const img: string | undefined = c.foto || c.imagen || c.organizacion?.logo;
              return (
                <li key={c.id} className="relative z-10 min-w-0">
                  <Link to={`/competencias/${c.id}`} className="flex h-16 items-center gap-2 rounded-xl bg-white/10 p-2 transition hover:bg-white/20">
                    {img ? (
                      <img src={img} alt="" className="h-10 w-10 flex-shrink-0 rounded-lg bg-white object-cover" loading="lazy" />
                    ) : (
                      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-white/20 text-xs font-black" aria-hidden="true">
                        {(c.nombre || '?').slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-xs font-bold leading-tight">{c.nombre}</span>
                      {c.estado === 'en_curso' && <span className="mt-0.5 block text-2xs font-semibold text-emerald-200">En curso</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

// ── 3. Overtime TV ──────────────────────────────────────────────────────────
type CatalogoTv = { items: VideoTv[]; canales: CanalTv[]; desfase: number };
type VivoResp = { vivos: VivoTv[]; canales: { slug: string; vivos: VivoTv[] }[] };

const useTv = () => {
  const { data: catalogo, isLoading } = useQuery({
    queryKey: ['tv-catalogo'],
    queryFn: async (): Promise<CatalogoTv> => {
      const r = await fetchWithAuth<{ ahora: number; items: VideoTv[]; canales?: CanalTv[] }>('/tv/videos');
      return { items: r.items ?? [], canales: r.canales ?? [], desfase: (r.ahora ?? Date.now()) - Date.now() };
    },
    staleTime: 1000 * 60 * 5,
  });
  const conVivo = (catalogo?.canales ?? []).some((c) => c.conVivo);
  const { data: vivo } = useQuery({
    queryKey: ['tv-vivo'],
    queryFn: () => fetchWithAuth<VivoResp>('/tv/vivo'),
    enabled: conVivo,
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  const ahora = Date.now() + (catalogo?.desfase ?? 0);
  const actual = catalogo ? grilla(catalogo.items, '', ahora, 0, 0, catalogo.canales).actual : null;
  const vivoAhora = vivo?.vivos?.find((v) => v.embebible !== false) ?? null;
  return { catalogo, isLoading, actual, ahora, vivoAhora, vivo };
};

/** Fondo de TV en celular: lo que está al aire, sin sonido. Con "reducir movimiento" o ahorro de datos, sólo la miniatura. */
const FondoTv = ({ videoId, segundo }: { videoId?: string; segundo: number }) => {
  // El segundo de arranque se fija al cambiar de video: si siguiera a cada render, el iframe se recargaría.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const inicio = React.useMemo(() => segundo, [videoId]);
  if (!videoId) return null;
  const miniatura = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  return (
    <>
      <img src={miniatura} alt="" className="h-full w-full object-cover" />
      {!sinMovimiento() && (
        <iframe
          title="Overtime TV de fondo"
          tabIndex={-1}
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&controls=0&playsinline=1&modestbranding=1&rel=0&start=${Math.max(0, Math.floor(inicio))}`}
          allow="autoplay; encrypted-media"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[180%] w-[320%] -translate-x-1/2 -translate-y-1/2"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/30" />
    </>
  );
};

const TvDetalle = ({ tv }: { tv: ReturnType<typeof useTv> }) => {
  const { catalogo, isLoading, actual, vivoAhora, vivo } = tv;
  if (isLoading) return <Cargando />;
  if (!catalogo || catalogo.items.length === 0) return <Vacio texto="Todavía no hay videos en Overtime TV." />;
  const v = actual?.video;
  const canalVivo = catalogo.canales.find((c) => c.soloVivo);
  const vivosPorCanal = (slug: string) => vivo?.canales?.find((c) => c.slug === slug)?.vivos.length ?? 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {vivoAhora ? (
        <Link to={canalVivo ? `/tv?canal=${encodeURIComponent(canalVivo.slug)}` : '/tv'} className="relative z-10 block rounded-xl bg-red-600 p-3 ring-2 ring-white/30 hover:bg-red-500">
          <span className="flex items-center gap-1.5 text-2xs font-black uppercase tracking-wider">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" aria-hidden="true" /> En vivo ahora
          </span>
          <span className="mt-1 line-clamp-2 block text-sm font-bold">{vivoAhora.titulo}</span>
        </Link>
      ) : v ? (
        <Link to="/tv" className="relative z-10 block overflow-hidden rounded-xl bg-black/30 hover:bg-black/40">
          <img src={`https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`} alt="" className="aspect-video w-full object-cover opacity-90" loading="lazy" />
          <span className="block p-2">
            <span className="text-2xs font-bold uppercase tracking-wider text-white/80">Al aire</span>
            <span className="block truncate text-sm font-bold">
              {v.partidoId ? `${v.equipoLocal?.nombre ?? 'Local'} vs ${v.equipoVisitante?.nombre ?? 'Visitante'}` : v.titulo || 'Video'}
            </span>
          </span>
        </Link>
      ) : null}
      {catalogo.canales.length > 0 && (
        <div className="min-h-0 flex-1 overflow-hidden">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-white/90">Canales</p>
          <ul className="space-y-1 text-sm">
            {catalogo.canales.map((c) => {
              const enVivo = vivosPorCanal(c.slug);
              return (
                <li key={c.slug} className="relative z-10">
                  <Link to={`/tv?canal=${encodeURIComponent(c.slug)}`} className="flex h-[26px] items-center gap-2 rounded-lg bg-white/10 px-2 hover:bg-white/20">
                    <span className="min-w-0 flex-1 truncate font-semibold">{c.nombre}</span>
                    {enVivo > 0 ? (
                      <span className="rounded bg-red-600 px-1.5 text-2xs font-black uppercase">Vivo</span>
                    ) : !c.soloVivo ? (
                      <span className="text-2xs tabular-nums text-white/80">{c.ids.length}</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

// ── Página ──────────────────────────────────────────────────────────────────
const LandingPage: React.FC = () => {
  usePageTitle();
  const [instalarAppAbierto, setInstalarAppAbierto] = useState(false);
  const [yaInstalada] = useState(esStandalone);

  // Fondo gris suave de borde a borde sólo en la home: amortigua el contraste con los pilares sin
  // dejar un "cuadrado gris" del ancho del <main> sobre el blanco general. Se restaura al salir.
  useEffect(() => {
    const anterior = document.body.style.backgroundColor;
    document.body.style.backgroundColor = '#f1f5f9'; // slate-100
    return () => { document.body.style.backgroundColor = anterior; };
  }, []);

  const { data: competencias = [], isLoading: cargandoComps } = useQuery({
    queryKey: ['competencias'],
    queryFn: () => CompetenciaService.getAll().catch(() => [] as Competencia[]),
    staleTime: 1000 * 60 * 5,
  });
  const tv = useTv();
  // Sólo para los escudos del mosaico de fondo (clave propia para no chocar con otras vistas de equipos).
  const { data: equipos = [] } = useQuery({
    queryKey: ['home-escudos'],
    queryFn: () => EquipoService.getAll().catch(() => [] as Equipo[]),
    staleTime: 1000 * 60 * 30,
  });
  // Ranked activas primero (en curso → próximas → finalizadas), sin canceladas.
  const rankeds = competencias
    .filter((c) => c.rankedEnabled && c.estado !== 'cancelada')
    .sort((a, b) => (ORDEN_ESTADO[a.estado || ''] ?? 9) - (ORDEN_ESTADO[b.estado || ''] ?? 9));
  const fondoVideoId = tv.vivoAhora?.videoId ?? tv.actual?.video.videoId;
  const segundoTv = tv.vivoAhora ? 0 : tv.actual ? tv.actual.video.inicio + (tv.ahora - tv.actual.desde) / 1000 : 0;

  return (
    // Alto = pantalla − header − barra inferior, medidos en vivo por Navbar (variables CSS). En lg se
    // resta además el lg:pb-6 (1.5rem) propio del <main>, que en escritorio no depende de la barra.
    <div className="-mx-4 -mt-6">
      <h1 className="sr-only">Overtime: el dodgeball, en un solo lugar.</h1>
      <div className="mx-auto flex h-[calc(100dvh-var(--alto-header,3.5rem)-var(--alto-barra-inferior,4rem))] max-w-6xl flex-col gap-3 px-4 py-3 lg:h-[calc(100dvh-var(--alto-header,4rem)-1.5rem)] lg:gap-4 lg:py-4">
        {/* Celular: una columna. Tablet y escritorio: 3 columnas a todo el alto. */}
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 md:grid md:grid-cols-3 md:gap-3 lg:gap-4">
          <Pilar
            to="/ranking"
            numero="1"
            titulo="League of Dodgeball"
            bajada="El ranking de jugadores. ¿Quién está arriba?"
            fondo="bg-gradient-to-br from-violet-800 to-indigo-950"
            fondoMovil={
              <>
                <div className="absolute -bottom-10 -left-8 h-56 w-56 rounded-full bg-fuchsia-500/30 blur-3xl" />
                <div className="absolute -right-6 top-2 h-40 w-40 rounded-full bg-amber-400/25 blur-3xl" />
                <FondoRankingVivo />
              </>
            }
            enlaces={[{ to: '/lod', label: '¿Qué es LoD?' }, { to: '/jugadores', label: 'Jugadores' }]}
          >
            <RankingRotativo />
            <CarruselRanked competencias={rankeds} />
          </Pilar>

          <Pilar
            to="/competencias"
            numero="2"
            titulo="Competencias"
            bajada="Ligas y torneos: fixture, tablas y resultados."
            fondo="bg-gradient-to-br from-emerald-700 to-teal-950"
            // Prueba: mosaico de logos. Para volver a la llave de torneo: fondoMovil={<FondoLlave />}
            fondoMovil={<FondoMosaico competencias={competencias} equipos={equipos} />}
            enlaces={[{ to: '/equipos', label: 'Equipos' }, { to: '/sedes', label: 'Sedes' }]}
          >
            <CompetenciasGrid competencias={competencias} isLoading={cargandoComps} />
          </Pilar>

          <Pilar
            to="/tv"
            numero="3"
            titulo="Overtime TV"
            bajada="Donde mirar dodgeball: en vivo y los mejores partidos, todo el día."
            fondo="bg-gradient-to-br from-red-700 to-slate-950"
            fondoMovil={<FondoTv videoId={fondoVideoId} segundo={segundoTv} />}
            enlaces={[{ to: '/partidos', label: 'Partidos' }, { to: '/como-se-juega', label: 'Cómo se juega' }]}
          >
            <TvDetalle tv={tv} />
          </Pilar>
        </div>

        <footer className="flex flex-wrap justify-center gap-2">
          <Link
            to="/reglamento"
            className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white/70 px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur transition hover:border-slate-400 hover:bg-white"
          >
            <span aria-hidden="true">📘</span> Reglamento
          </Link>
          {!yaInstalada && (
            <button
              type="button"
              onClick={() => setInstalarAppAbierto(true)}
              className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              <span aria-hidden="true">📲</span> Descargar la app
            </button>
          )}
        </footer>
      </div>

      {instalarAppAbierto && <InstalarAppModal onClose={() => setInstalarAppAbierto(false)} />}
    </div>
  );
};

export default LandingPage;
