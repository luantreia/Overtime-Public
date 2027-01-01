import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { CompetenciaService, type Competencia } from '../../competencias/services/competenciaService';
import { agruparCompetencias, porEstado } from '../../competencias/utils/agruparCompetencias';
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
// Decorativa: el clic lo recibe el enlace del título, que cubre la tarjeta. Sin `pointer-events-none`
// el `translate` del hover la pone por encima del enlace y el clic se pierde.
const Flecha = () => (
  <span
    className="flex h-10 w-10 flex-shrink-0 items-center justify-center pointer-events-none rounded-full bg-white text-slate-900 shadow-md transition group-hover:translate-x-0.5 group-hover:bg-slate-100"
    aria-hidden="true"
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
        {/* "Stretched link": el título cubre toda la tarjeta; los enlaces internos van con z-10.
            La sombra va con text-shadow: `drop-shadow` es un filtro y encerraría el enlace en el título. */}
        <h2 className="text-2xl font-black leading-tight tracking-tight [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">
          <Link to={to} className="after:absolute after:inset-0 after:content-[''] focus:outline-none">{titulo}</Link>
        </h2>
        <p className="mt-1 text-sm leading-snug text-white/90 [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">{bajada}</p>
      </div>
      <Flecha />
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
  const href = `/ranking?modalidad=${ambito.modalidad}&categoria=${ambito.categoria}&temporada=historico`; // la tarjeta muestra el histórico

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
 * Tabla de posiciones tenue que "se juega" sola, en un ciclo por fases:
 *  1. final:  aparece "Partido finalizado · Rojo gana" y se marcan con un punto rojo/azul los
 *             jugadores de cada equipo.
 *  2. luz:    se prenden: los ganadores en verde con +12…+20, los perdedores en rojo con −12…−20.
 *  3. mover:  se aplican los puntos y las filas que cambian de puesto se deslizan a su lugar,
 *             resaltadas con ↑/↓, sin apagar los colores de los puntos.
 *  4. calma:  se apaga todo y, tras una pausa, se juega otro partido.
 * Decorativa: filas anónimas (sin nombres) y puntajes simulados, para no mostrar datos falsos de
 * jugadores reales. Con "reducir movimiento" queda quieta.
 */
type FilaSim = { id: number; rating: number };
type PartidoSim = { rojo: number[]; azul: number[]; ganador: 'rojo' | 'azul'; deltas: Record<number, number> };
type FaseSim = 'calma' | 'final' | 'luz' | 'mover';
const ALTO_FILA_SIM = 34; // px: h-7 (28) + gap 6
const INICIAL_SIM: FilaSim[] = [1640, 1601, 1572, 1540, 1512, 1488, 1455].map((rating, id) => ({ id, rating }));
const DURACION_FASE: Record<FaseSim, number> = { final: 1100, luz: 1500, mover: 1900, calma: 1000 };

const mezclar = <T,>(a: T[]) => [...a].sort(() => Math.random() - 0.5);
const ordenar = (f: FilaSim[]) => [...f].sort((x, y) => y.rating - x.rating);

const FondoRankingVivo = () => {
  const [filas, setFilas] = useState(INICIAL_SIM);
  const [fase, setFase] = useState<FaseSim>('calma');
  const [partido, setPartido] = useState<PartidoSim | null>(null);
  const [movidos, setMovidos] = useState<Record<number, 'sube' | 'baja'>>({});
  /**
   * Hitos del partido (se muestran sobre la fila mientras se reacomoda la tabla):
   * 👑 nuevo número 1 · 🔥 racha de 3+ victorias seguidas · 🚀 subió 2+ puestos de una.
   */
  const [hitos, setHitos] = useState<Record<number, string>>({});
  const rachasRef = useRef<Record<number, number>>({});
  const filasRef = useRef(filas);
  filasRef.current = filas;

  useEffect(() => {
    if (sinMovimiento()) return;
    let t = 0;
    let p: PartidoSim | null = null;
    const ir = (siguiente: FaseSim) => {
      if (siguiente === 'final') {
        // 2 o 3 jugadores por equipo, elegidos al azar.
        const ids = mezclar(filasRef.current.map((f) => f.id));
        const k = Math.random() < 0.5 ? 2 : 3;
        const ganador = Math.random() < 0.5 ? 'rojo' : 'azul';
        const rojo = ids.slice(0, k);
        const azul = ids.slice(k, k * 2);
        const deltas: Record<number, number> = {};
        for (const id of [...rojo, ...azul]) {
          const d = 12 + Math.floor(Math.random() * 9); // 12…20
          deltas[id] = (ganador === 'rojo') === rojo.includes(id) ? d : -d;
        }
        p = { rojo, azul, ganador, deltas };
        setPartido(p);
        setMovidos({});
      } else if (siguiente === 'mover' && p) {
        const antes = ordenar(filasRef.current).map((f) => f.id);
        const nuevas = filasRef.current.map((f) => ({ ...f, rating: f.rating + (p!.deltas[f.id] ?? 0) }));
        const despues = ordenar(nuevas).map((f) => f.id);
        const m: Record<number, 'sube' | 'baja'> = {};
        const h: Record<number, string> = {};
        despues.forEach((id, i) => {
          const j = antes.indexOf(id);
          if (i < j) m[id] = 'sube';
          else if (i > j) m[id] = 'baja';
          if (j - i >= 2) h[id] = `🚀 +${j - i} puestos`;
        });
        // Rachas: ganar suma, perder corta.
        for (const [idStr, d] of Object.entries(p.deltas)) {
          const id = Number(idStr);
          rachasRef.current[id] = d > 0 ? (rachasRef.current[id] ?? 0) + 1 : 0;
          if (d > 0 && rachasRef.current[id] >= 3) h[id] = `🔥 ${rachasRef.current[id]} seguidas`;
        }
        if (despues[0] !== antes[0]) h[despues[0]] = '👑 Nuevo número 1';
        setMovidos(m);
        setHitos(h);
        setFilas(nuevas);
      } else if (siguiente === 'calma') {
        p = null;
        setPartido(null);
        setMovidos({});
        setHitos({});
      }
      setFase(siguiente);
      const orden: FaseSim[] = ['final', 'luz', 'mover', 'calma'];
      const prox = orden[(orden.indexOf(siguiente) + 1) % orden.length];
      t = window.setTimeout(() => ir(prox), DURACION_FASE[siguiente]);
    };
    t = window.setTimeout(() => ir('final'), 800);
    return () => window.clearTimeout(t);
  }, []);

  const pos = new Map(ordenar(filas).map((f, i) => [f.id, i]));
  const prendido = fase === 'luz' || fase === 'mover';

  return (
    <div className="absolute inset-y-0 right-0 flex w-[65%] items-center justify-end pr-3">
    <AjustarAlto>
      <div className="flex w-full flex-col">
      <p
        className={`mb-1.5 self-start rounded-full px-2 py-0.5 text-2xs font-black uppercase tracking-wider transition-opacity duration-500 ${
          partido ? 'opacity-100' : 'opacity-0'
        } ${partido?.ganador === 'azul' ? 'bg-sky-500/30 text-sky-100/80' : 'bg-red-500/30 text-red-100/80'}`}
      >
        Partido finalizado · {partido?.ganador === 'azul' ? 'Azul' : 'Rojo'} gana
      </p>
      <div className="relative w-full" style={{ height: filas.length * ALTO_FILA_SIM }}>
        {filas.map((f) => {
          const i = pos.get(f.id) ?? 0;
          const equipo = partido?.rojo.includes(f.id) ? 'rojo' : partido?.azul.includes(f.id) ? 'azul' : null;
          const delta = partido?.deltas[f.id];
          const gano = prendido && delta !== undefined && delta > 0;
          const perdio = prendido && delta !== undefined && delta < 0;
          const mov = movidos[f.id];
          return (
            <div
              key={f.id}
              className={`absolute inset-x-0 flex h-7 items-center gap-1.5 rounded-md px-2 transition-[top,background-color,box-shadow] duration-700 ease-out ${
                gano ? 'bg-emerald-400/25' : perdio ? 'bg-rose-500/25' : 'bg-white/[0.07]'
              } ${mov && fase === 'mover' ? 'z-10 shadow-[0_0_0_2px_rgba(255,255,255,0.35)]' : ''}`}
              style={{ top: i * ALTO_FILA_SIM }}
            >
              <span className={`w-5 text-lg font-black tabular-nums ${i === 0 ? 'text-amber-300/50' : 'text-white/25'}`}>{i + 1}</span>
              <span
                className={`h-2 w-2 flex-shrink-0 rounded-full transition-opacity duration-300 ${equipo ? 'opacity-90' : 'opacity-0'} ${
                  equipo === 'azul' ? 'bg-sky-400' : 'bg-red-500'
                }`}
              />
              <span className="relative flex h-full flex-1 items-center">
                <span className="h-2 w-full rounded-full bg-white/10" style={{ maxWidth: `${85 - f.id * 7}%` }} />
                {/* Hito sobre la barra de la fila (no ocupa lugar extra). */}
                <span
                  className={`absolute left-0 whitespace-nowrap rounded-full bg-amber-400/90 px-1.5 py-px text-2xs font-black text-slate-950 shadow transition-all duration-500 ${
                    hitos[f.id] && fase === 'mover' ? 'scale-100 opacity-100' : 'scale-75 opacity-0'
                  }`}
                >
                  {hitos[f.id] ?? ''}
                </span>
              </span>
              <span className={`w-3 text-xs font-black transition-opacity ${mov && fase === 'mover' ? 'opacity-80' : 'opacity-0'} ${mov === 'sube' ? 'text-emerald-300' : 'text-rose-300'}`}>
                {mov === 'sube' ? '↑' : mov === 'baja' ? '↓' : ''}
              </span>
              <span className="w-10 text-right text-xs font-black tabular-nums text-white/35">{f.rating}</span>
              <span
                className={`w-8 text-right text-xs font-black tabular-nums transition-opacity duration-500 ${
                  gano ? 'text-emerald-300/90 opacity-100' : perdio ? 'text-rose-300/90 opacity-100' : 'opacity-0'
                }`}
              >
                {delta !== undefined ? (delta > 0 ? `+${delta}` : `−${-delta}`) : ''}
              </span>
            </div>
          );
        })}
      </div>
      </div>
    </AjustarAlto>
    </div>
  );
};

/**
 * Escala su contenido (proporcionalmente, sin recortarlo) para que entre en el alto del contenedor
 * padre. En celulares chicos la tarjeta es más baja y la tabla de fondo se achica entera en vez de
 * perder filas por abajo. Nunca agranda (máximo 1).
 */
const AjustarAlto = ({ children }: { children: React.ReactNode }) => {
  const caja = useRef<HTMLDivElement>(null);
  const contenido = useRef<HTMLDivElement>(null);
  const [escala, setEscala] = useState(1);
  useEffect(() => {
    const c = caja.current;
    const k = contenido.current;
    if (!c || !k) return;
    const medir = () => {
      const disponible = c.clientHeight - 16; // un poco de aire arriba y abajo
      const natural = k.scrollHeight;
      setEscala(natural > 0 ? Math.min(1, Math.max(0.4, disponible / natural)) : 1);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(c);
    ro.observe(k);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={caja} className="flex h-full w-full items-center justify-end">
      <div ref={contenido} className="w-full origin-right" style={{ transform: `scale(${escala})` }}>
        {children}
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

/**
 * Columnas que comparten UN pozo de logos. Cada columna tiene las celdas justas para cubrir su
 * alto más una de reserva; cuando una celda sale por un borde (ya fuera de la vista), devuelve su
 * logo al pozo y toma el que lleva más tiempo esperando. Como en total hay menos celdas que logos,
 * nunca hay dos iguales en pantalla, y un logo que se fue de una columna puede reaparecer en otra.
 * Así entran muchas más columnas que repartiendo logos fijos por columna.
 * La posición se actualiza con requestAnimationFrame directo sobre el DOM (sin re-render).
 */
const CELDA_MOSAICO = 48; // px, w-12
const GAP_MOSAICO = 8; // px, gap-2
const PASO_MOSAICO = CELDA_MOSAICO + GAP_MOSAICO;
const MAX_COLUMNAS_MOSAICO = 14;

const FondoMosaico = ({ competencias, equipos }: { competencias: Competencia[]; equipos: Equipo[] }) => {
  const enCursoPrimero = [...competencias].sort((a, b) => Number(b.estado === 'en_curso') - Number(a.estado === 'en_curso'));
  const logos = intercalar(
    unicos(enCursoPrimero.map((c) => c.foto || c.imagen)),
    unicos(enCursoPrimero.map((c) => c.organizacion?.logo)),
    unicos(equipos.map((e) => e.escudo)),
  );
  const claveLogos = logos.join('|');

  const contRef = useRef<HTMLDivElement>(null);
  const [grilla, setGrilla] = useState<{ cols: number; filas: number; paso: number } | null>(null);

  // Primero se llenan las columnas a lo ancho; después se reparten los logos que haya entre ellas.
  // Con pocos logos por columna, se separan más en vertical (paso mayor) en lugar de quitar
  // columnas: queda un mosaico más espaciado pero que cubre toda la tarjeta.
  useEffect(() => {
    const el = contRef.current;
    if (!el) return;
    const medir = () => {
      const alto = el.clientHeight;
      const caben = Math.max(1, Math.floor((el.clientWidth + GAP_MOSAICO) / PASO_MOSAICO));
      // Cada columna necesita al menos 2 celdas (una a la vista y una de reserva); se deja ≥1 logo en el pozo.
      // Misma separación en vertical que entre columnas (gap-2): el paso es siempre una celda + gap.
      // Cada columna lleva las celdas para cubrir el alto + 2 de reserva (siempre hay una fuera de la
      // vista para el recambio). Si los logos no alcanzan para todas las columnas, se usan menos, centradas.
      const filas = Math.ceil(alto / PASO_MOSAICO) + 2;
      const cols = Math.max(2, Math.min(MAX_COLUMNAS_MOSAICO, caben, Math.floor((logos.length - 1) / filas)));
      const paso = PASO_MOSAICO;
      setGrilla((g) => (g && g.cols === cols && g.filas === filas && g.paso === paso ? g : { cols, filas, paso }));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveLogos]);

  useEffect(() => {
    const el = contRef.current;
    if (!el || !grilla || grilla.cols < 2) return;
    const { cols, filas, paso: PASO } = grilla;
    const ciclo = filas * PASO;
    const imgs = Array.from(el.querySelectorAll<HTMLImageElement>('img[data-celda]'));
    const pozo = logos.slice(cols * filas);
    // Velocidad y sentido propios por columna (px/s), alternando subida y bajada.
    const vel = Array.from({ length: cols }, (_, c) => (9 + ((c * 37) % 13)) * (c % 2 ? -1 : 1)); // 9…21 px/s
    const offset = Array.from({ length: cols }, (_, c) => (c * 131) % ciclo);
    const prevY: number[] = imgs.map(() => 0);

    const posicionar = (dt: number) => {
      for (let c = 0; c < cols; c++) {
        offset[c] = (((offset[c] + vel[c] * dt) % ciclo) + ciclo) % ciclo;
        for (let f = 0; f < filas; f++) {
          const k = c * filas + f;
          const img = imgs[k];
          if (!img) continue;
          const y = ((f * PASO + offset[c]) % ciclo) - PASO;
          // Saltó de un borde al otro: está fuera de la vista, se le cambia el logo.
          if (dt > 0 && Math.abs(y - prevY[k]) > ciclo / 2 && pozo.length) {
            pozo.push(img.dataset.src!);
            const nuevo = pozo.shift()!;
            img.dataset.src = nuevo;
            img.src = nuevo;
          }
          prevY[k] = y;
          img.style.transform = `translate3d(0,${y}px,0)`;
        }
      }
    };
    posicionar(0);
    if (sinMovimiento()) return;
    let raf = 0;
    let antes = performance.now();
    const paso = (ahora: number) => {
      posicionar(Math.min(0.05, (ahora - antes) / 1000));
      antes = ahora;
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grilla, claveLogos]);

  // Muy pocos logos para dos columnas completas sin repetir: la llave de torneo.
  if (logos.length < 6 || (grilla && grilla.cols * grilla.filas >= logos.length)) return <FondoLlave />;
  const cols = grilla?.cols ?? 0;
  const filas = grilla?.filas ?? 0;
  return (
    <>
      <style>{`
        @keyframes mosaico-girar { from { transform: rotate(-16deg) scale(1.3); } to { transform: rotate(-6deg) scale(1.3); } }
        .mosaico-giro { animation: mosaico-girar 14s ease-in-out infinite alternate; }
        @media (prefers-reduced-motion: reduce) { .mosaico-giro { animation: none; } }
      `}</style>
      {/* Área = la tarjeta (inset-0), girada y agrandada (scale 1.3) para que no queden esquinas vacías. */}
      <div className="absolute inset-0 opacity-25 [mask-image:linear-gradient(to_left,black_35%,transparent_90%)]">
        <div ref={contRef} className="mosaico-giro flex h-full w-full justify-center gap-2" style={{ transform: 'rotate(-12deg) scale(1.3)' }}>
          {Array.from({ length: cols }, (_, c) => (
            <div key={c} className="relative h-full w-12 flex-none">
              {Array.from({ length: filas }, (_, f) => {
                const src = logos[c * filas + f];
                return (
                  <img
                    key={f}
                    data-celda=""
                    data-src={src}
                    src={src}
                    alt=""
                    className="absolute left-0 top-0 aspect-square w-full rounded-lg bg-white object-cover grayscale will-change-transform"
                  />
                );
              })}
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
  const items = agruparCompetencias(competencias.filter((c) => c.estado !== 'cancelada' && !c.rankedEnabled)).sort(porEstado);
  const recomendadas = items.slice(0, n * 2);
  const enCurso = items.filter((c) => c.variante === 'en_curso').length;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/90">
        {enCurso > 0 ? `${enCurso} en curso · recomendadas` : 'Recomendadas'}
      </p>
      <div ref={ref} className="min-h-0 flex-1 overflow-hidden">
        {isLoading ? <Cargando /> : recomendadas.length === 0 ? <Vacio texto="No hay competencias cargadas todavía." /> : (
          <ul className="grid grid-cols-2 gap-2">
            {recomendadas.map((c) => {
              const img: string | undefined = c.foto || c.categorias[0].organizacion?.logo;
              return (
                <li key={c.id} className="relative z-10 min-w-0">
                  <Link to={c.enlace} className="flex h-16 items-center gap-2 rounded-xl bg-white/10 p-2 transition hover:bg-white/20">
                    {img ? (
                      <img src={img} alt="" className="h-10 w-10 flex-shrink-0 rounded-lg bg-white object-cover" loading="lazy" />
                    ) : (
                      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-white/20 text-xs font-black" aria-hidden="true">
                        {(c.nombre || '?').slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-xs font-bold leading-tight">{c.nombre}</span>
                      {c.variante === 'en_curso' && <span className="mt-0.5 block text-2xs font-semibold text-emerald-200">En curso</span>}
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
  // Tamaño "cover" del video 16:9 según la tarjeta real (en celulares chicos la tarjeta es más baja):
  // cubre todo sin franjas negras y agrandado un 20% para esconder los bordes de YouTube.
  const cajaRef = useRef<HTMLDivElement>(null);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = cajaRef.current;
    if (!el) return;
    const medir = () => {
      const W = el.clientWidth;
      const H = el.clientHeight;
      const w = Math.max(W, (H * 16) / 9) * 1.2;
      setTam({ w, h: (w * 9) / 16 });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [videoId]);
  if (!videoId) return null;
  const miniatura = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  return (
    <div ref={cajaRef} className="absolute inset-0 overflow-hidden">
      <img src={miniatura} alt="" className="h-full w-full object-cover" />
      {!sinMovimiento() && tam.w > 0 && (
        <iframe
          title="Overtime TV de fondo"
          tabIndex={-1}
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&controls=0&playsinline=1&modestbranding=1&rel=0&start=${Math.max(0, Math.floor(inicio))}`}
          allow="autoplay; encrypted-media"
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ width: tam.w, height: tam.h }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/30" />
    </div>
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

        {/* En celular van a la izquierda para no quedar debajo del botón de feedback; Reglamento está en "Más". */}
        <footer className="flex flex-wrap gap-2 sm:justify-center">
          <Link
            to="/quiero-jugar"
            className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-3 py-2 sm:px-4 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
          >
            <span aria-hidden="true" className="hidden sm:inline">🤾</span> Quiero jugar
          </Link>
          <Link
            to="/empezar"
            className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white/70 px-3 py-2 sm:px-4 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur transition hover:border-slate-400 hover:bg-white"
          >
            <span aria-hidden="true" className="hidden sm:inline">🧭</span> Cómo empezar
          </Link>
          <Link
            to="/reglamento"
            className="hidden items-center gap-2 rounded-full border border-slate-300 bg-white/70 px-3 py-2 sm:px-4 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur transition hover:border-slate-400 hover:bg-white sm:inline-flex"
          >
            <span aria-hidden="true" className="hidden sm:inline">📘</span> Reglamento
          </Link>
          {!yaInstalada && (
            <button
              type="button"
              onClick={() => setInstalarAppAbierto(true)}
              className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-3 py-2 sm:px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              <span aria-hidden="true" className="hidden sm:inline">📲</span> Descargar la app
            </button>
          )}
        </footer>
      </div>

      {instalarAppAbierto && <InstalarAppModal onClose={() => setInstalarAppAbierto(false)} />}
    </div>
  );
};

export default LandingPage;
