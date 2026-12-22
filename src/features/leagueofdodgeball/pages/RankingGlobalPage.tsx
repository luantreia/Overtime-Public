import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RankedService, type LeaderboardItem } from '../../competencias/services/rankedService';
import { CompetenciaService, type Competencia } from '../../competencias/services/competenciaService';
import { TemporadaService } from '../../competencias/services/temporadaService';
import { PlayerRankedHistoryModal } from '../../competencias/components/PlayerRankedHistoryModal';
import { type RankingScope } from '../../competencias/components/RankingCardHeader';
import { MagnifyingGlassIcon, TrophyIcon } from '@heroicons/react/24/outline';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { codigoSoporteDe } from '../../../shared/utils/codigoSoporte';

/**
 * Ranking en una sola vista (sin scroll de página): título + buscador en una línea, ámbitos
 * (Global y cada competencia ranked) como chips, filtros compactos y la lista con scroll propio.
 * Todo el estado vive en la URL para poder compartir un ranking puntual:
 *   /ranking?modalidad=Cloth&categoria=Mixto            → global
 *   /ranking?competencia=<id>&temporada=<id>            → ranking de una competencia (y temporada)
 */

// Para figurar hace falta al menos un partido rankeado: el backend guarda filas con 0 PJ.
const MIN_PARTIDOS = 1;

const MODALIDADES = ['Foam', 'Cloth'] as const;
const CATEGORIAS = ['Libre', 'Masculino', 'Femenino', 'Mixto'] as const;
type Modalidad = (typeof MODALIDADES)[number];
type Categoria = (typeof CATEGORIAS)[number];

const leer = <T extends string>(valor: string | null, opciones: readonly T[], porDefecto: T): T =>
  (opciones as readonly string[]).includes(valor ?? '') ? (valor as T) : porDefecto;
const capitalizar = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '');

const Segmentado = <T extends string>({ opciones, valor, onCambio, etiqueta }: { opciones: readonly T[]; valor: T; onCambio: (v: T) => void; etiqueta: string }) => (
  <div role="group" aria-label={etiqueta} className="flex shrink-0 rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
    {opciones.map((o) => (
      <button
        key={o}
        type="button"
        aria-pressed={valor === o}
        onClick={() => onCambio(o)}
        className={`rounded-md px-2.5 py-1 transition ${valor === o ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
      >
        {o}
      </button>
    ))}
  </div>
);

/**
 * Cinta infinita de chips: se desliza sola despacio, se puede arrastrar (mouse o dedo) para
 * adelante o atrás y al soltar conserva el impulso y vuelve de a poco a la velocidad normal.
 * La lista va duplicada y al pasar una vuelta se reinicia sin salto. Un arrastre no cuenta como
 * click. Con pocos ítems (entran todos) queda quieta. Con "reducir movimiento" no avanza sola.
 */
const VEL_CRUCERO = 22; // px/s
const GAP_CINTA = 8; // gap-2
/** Largo de una vuelta = donde termina el último ítem del primer juego + el gap. */
const largoVuelta = (pista: HTMLElement, n: number) => {
  const ultimo = pista.children[n - 1] as HTMLElement | undefined;
  return ultimo ? ultimo.offsetLeft - (pista.children[0] as HTMLElement).offsetLeft + ultimo.offsetWidth + GAP_CINTA : 0;
};
const CintaInfinita = ({ n, render }: { n: number; render: (i: number, copia: boolean) => React.ReactNode }) => {
  const marco = React.useRef<HTMLDivElement>(null);
  const pista = React.useRef<HTMLDivElement>(null);
  const fis = React.useRef({ pos: 0, vel: VEL_CRUCERO, arrastrando: false, x: 0, t: 0, movido: 0 });
  const [cinta, setCinta] = useState(false);

  // ¿Hace falta moverse? Sólo si los ítems no entran en el ancho disponible.
  React.useEffect(() => {
    const m = marco.current;
    const p = pista.current;
    if (!m || !p) return;
    const medir = () => setCinta(largoVuelta(p, n) > m.clientWidth);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(m);
    return () => ro.disconnect();
  }, [n]);

  React.useEffect(() => {
    const p = pista.current;
    if (!p) return;
    if (!cinta) {
      p.style.transform = '';
      fis.current.pos = 0;
      return;
    }
    const reducir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const crucero = reducir ? 0 : VEL_CRUCERO;
    const f = fis.current;
    let raf = 0;
    let antes = performance.now();
    const paso = (ahora: number) => {
      const dt = Math.min(0.05, (ahora - antes) / 1000);
      antes = ahora;
      if (!f.arrastrando) {
        f.vel += (crucero - f.vel) * Math.min(1, dt * 1.2);
        f.pos += f.vel * dt;
      }
      const vuelta = largoVuelta(p, n);
      if (vuelta > 0) f.pos = ((f.pos % vuelta) + vuelta) % vuelta;
      p.style.transform = `translate3d(${-f.pos}px,0,0)`;
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [cinta, n]);

  const apretar = (e: React.PointerEvent) => {
    Object.assign(fis.current, { arrastrando: true, x: e.clientX, t: performance.now(), movido: 0, vel: 0 });
  };
  const mover = (e: React.PointerEvent) => {
    const f = fis.current;
    if (!f.arrastrando) return;
    const ahora = performance.now();
    const dx = e.clientX - f.x;
    f.pos -= dx;
    f.vel = f.vel * 0.6 + (-dx / (Math.max(1, ahora - f.t) / 1000)) * 0.4;
    f.movido += Math.abs(dx);
    const el = e.currentTarget as HTMLElement;
    if (f.movido > 5 && !el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
    f.x = e.clientX;
    f.t = ahora;
  };
  const soltar = () => {
    const f = fis.current;
    f.arrastrando = false;
    if (performance.now() - f.t > 120) f.vel = 0;
    f.vel = Math.max(-2000, Math.min(2000, f.vel));
  };

  return (
    <div
      ref={marco}
      className={`min-w-0 flex-1 overflow-hidden ${cinta ? 'cursor-grab touch-pan-y select-none active:cursor-grabbing' : ''} [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-24px),transparent)]`}
      onPointerDown={cinta ? apretar : undefined}
      onPointerMove={cinta ? mover : undefined}
      onPointerUp={cinta ? soltar : undefined}
      onPointerCancel={cinta ? soltar : undefined}
      onClickCapture={(e) => {
        if (fis.current.movido > 5) {
          e.preventDefault();
          e.stopPropagation();
          fis.current.movido = 0;
        }
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      <div ref={pista} className="flex w-max gap-2 py-0.5 pl-1 will-change-transform">
        {Array.from({ length: n }, (_, i) => render(i, false))}
        {/* Copia para la vuelta infinita: sólo cuando la cinta se mueve. */}
        {cinta && Array.from({ length: n }, (_, i) => render(i, true))}
      </div>
    </div>
  );
};

const Delta = ({ v }: { v?: number }) =>
  !v ? (
    <span className="w-9 text-right text-2xs tabular-nums text-muted">—</span>
  ) : (
    <span className={`w-9 text-right text-2xs font-bold tabular-nums ${v > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
      {v > 0 ? '+' : ''}
      {Math.round(v)}
    </span>
  );

export default function RankingGlobalPage() {
  usePageTitle('Ranking ELO de dodgeball', {
    description: 'Ranking ELO de jugadores de dodgeball en foam y cloth: rating, partidos jugados, victorias y derrotas según los partidos rankeados.',
  });
  const [params, setParams] = useSearchParams();
  const competenciaId = params.get('competencia') ?? '';
  const temporadaId = params.get('temporada') ?? '';
  const modalidadGlobal = leer<Modalidad>(params.get('modalidad'), MODALIDADES, 'Foam');
  const categoriaGlobal = leer<Categoria>(params.get('categoria'), CATEGORIAS, 'Libre');
  const setParam = (cambios: Record<string, string | null>) => {
    const sig = new URLSearchParams(params);
    for (const [k, v] of Object.entries(cambios)) {
      if (v) sig.set(k, v);
      else sig.delete(k);
    }
    setParams(sig, { replace: true });
  };

  const [busqueda, setBusqueda] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState<{ id: string; name: string } | null>(null);

  // Competencias ranked (para los chips de ámbito): activas primero.
  const { data: competencias = [] } = useQuery({
    queryKey: ['competencias'],
    queryFn: () => CompetenciaService.getAll(),
    staleTime: 1000 * 60 * 5,
  });
  const rankeds = useMemo(() => {
    const orden: Record<string, number> = { en_curso: 0, proximamente: 1, finalizada: 2 };
    return (competencias as Competencia[])
      .filter((c) => c.rankedEnabled && c.estado !== 'cancelada')
      .sort((a, b) => (orden[a.estado || ''] ?? 9) - (orden[b.estado || ''] ?? 9));
  }, [competencias]);
  const compActual = rankeds.find((c) => c.id === competenciaId) ?? null;

  const { data: temporadas = [] } = useQuery({
    queryKey: ['temporadas', competenciaId],
    queryFn: () => TemporadaService.getByCompetencia(competenciaId),
    enabled: Boolean(competenciaId),
    staleTime: 1000 * 60 * 5,
  });

  // En una competencia, modalidad y categoría son las de la competencia.
  const modalidad = compActual ? capitalizar(compActual.modalidad) || 'Foam' : modalidadGlobal;
  const categoria = compActual ? capitalizar(compActual.categoria) || 'Libre' : categoriaGlobal;

  const { data, isPending, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['ranking', competenciaId || 'global', temporadaId, modalidad, categoria, MIN_PARTIDOS],
    queryFn: () =>
      RankedService.getLeaderboard({
        modalidad,
        categoria,
        competition: competenciaId || undefined,
        season: temporadaId || undefined,
        minMatches: MIN_PARTIDOS,
        limit: 500,
      }),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 5,
    enabled: !competenciaId || Boolean(compActual),
  });
  const leaderboard: LeaderboardItem[] = data?.items ?? [];
  const q = busqueda.trim().toLowerCase();
  // El buscador busca jugadores (en la lista) y competencias ranked (en la cinta), a la vez.
  // La competencia elegida siempre queda visible aunque no coincida.
  const rankedsVisibles = q
    ? rankeds.filter((c) => c.nombre.toLowerCase().includes(q) || (c.organizacion?.nombre ?? '').toLowerCase().includes(q) || c.id === compActual?.id)
    : rankeds;
  // La posición es la del ranking completo, aunque se filtre por nombre.
  const filas = leaderboard
    .map((it, i) => ({ it, pos: i + 1 }))
    .filter(({ it }) => !q || (it.playerName ?? '').toLowerCase().includes(q));

  const scope: RankingScope = compActual
    ? temporadaId
      ? {
          tipo: 'competencia-temporada',
          competenciaNombre: compActual.nombre,
          temporadaNombre: temporadas.find((t) => t._id === temporadaId)?.nombre ?? '',
          organizacionNombre: compActual.organizacion?.nombre,
          modalidad,
        }
      : { tipo: 'competencia', competenciaNombre: compActual.nombre, organizacionNombre: compActual.organizacion?.nombre, modalidad }
    : { tipo: 'global', categoria, modalidad };

  return (
    // Alto fijo = pantalla − header − barra inferior (medidos por Navbar) − padding del <main>.
    <div className="mx-auto flex h-[calc(100dvh-var(--alto-header,3.5rem)-var(--alto-barra-inferior,4rem)-1.5rem)] max-w-6xl flex-col gap-2.5 lg:h-[calc(100dvh-var(--alto-header,4rem)-3rem)]">
      {/* Título + buscador en una línea */}
      <div className="flex items-center gap-3">
        <h1 className="shrink-0 text-lg font-black tracking-tight text-slate-900 sm:text-xl">Ranking</h1>
        <label className="relative ml-auto min-w-0 flex-1 sm:max-w-xs">
          <span className="sr-only">Buscar jugador o competencia ranked</span>
          <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar jugador o competencia…"
            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </label>
      </div>

      {/* Ámbitos: "Global" fijo + competencias ranked en una cinta infinita que se desliza sola. */}
      <div role="group" aria-label="Ámbito del ranking" className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setParam({ competencia: null, temporada: null })}
          aria-pressed={!compActual}
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
            !compActual ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          🌎 Global
        </button>
        {rankedsVisibles.length > 0 ? (
          <CintaInfinita
            n={rankedsVisibles.length}
            render={(i, copia) => {
              const c = rankedsVisibles[i];
              const activo = compActual?.id === c.id;
              const img: string | undefined = c.foto || c.imagen || c.organizacion?.logo;
              return (
                <button
                  key={`${c.id}-${copia ? 'b' : 'a'}`}
                  type="button"
                  onClick={() => setParam({ competencia: c.id, temporada: null })}
                  aria-pressed={activo}
                  aria-hidden={copia || undefined}
                  tabIndex={copia ? -1 : undefined}
                  title={c.nombre}
                  className={`flex max-w-[14rem] shrink-0 items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-sm font-semibold transition-colors ${
                    activo ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {img ? (
                    <img src={img} alt="" draggable={false} className="h-6 w-6 shrink-0 rounded-full bg-white object-cover" />
                  ) : (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200 text-2xs font-black text-slate-700" aria-hidden="true">
                      {c.nombre.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span className="truncate">{c.nombre}</span>
                  {c.estado === 'en_curso' && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-label="en curso" />}
                </button>
              );
            }}
          />
        ) : (
          q && <span className="text-xs text-muted">Ninguna competencia ranked coincide.</span>
        )}
      </div>

      {/* Filtros: en global, modalidad y categoría; en una competencia, la temporada. */}
      <div className="flex flex-wrap items-center gap-2">
        {compActual ? (
          <>
            <span className="text-xs font-semibold text-slate-600">
              {modalidad} · {categoria}
            </span>
            {temporadas.length > 0 && (
              <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-600">
                <span className="sr-only sm:not-sr-only">Temporada</span>
                <select
                  value={temporadaId}
                  onChange={(e) => setParam({ temporada: e.target.value || null })}
                  className="rounded-lg border border-slate-300 bg-white py-1 pl-2 pr-7 text-xs"
                >
                  <option value="">Todas</option>
                  {temporadas.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        ) : (
          <>
            <Segmentado etiqueta="Modalidad" opciones={MODALIDADES} valor={modalidadGlobal} onCambio={(v) => setParam({ modalidad: v })} />
            <Segmentado etiqueta="Categoría" opciones={CATEGORIAS} valor={categoriaGlobal} onCambio={(v) => setParam({ categoria: v })} />
          </>
        )}
        {!isPending && leaderboard.length > 0 && (
          <span className={`text-2xs text-muted ${compActual && temporadas.length > 0 ? '' : 'ml-auto'}`}>{leaderboard.length} jugadores</span>
        )}
      </div>

      {/* Lista: ocupa el resto y tiene su propio scroll */}
      <div className={`min-h-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-opacity ${isFetching && !isPending ? 'opacity-60' : ''}`} aria-busy={isFetching}>
        {isError && !data ? (
          <div className="p-4">
            <ErrorMessage
              title="No pudimos cargar el ranking"
              message={`Puede que el servidor esté arrancando. Probá de nuevo en unos segundos.${codigoSoporteDe(error)}`}
              onRetry={() => refetch()}
            />
          </div>
        ) : isPending ? (
          <div className="space-y-2 p-3" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="h-8 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : leaderboard.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <TrophyIcon className="h-10 w-10 text-muted" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-700">
              Sin jugadores rankeados en {compActual ? compActual.nombre : `${modalidad} · ${categoria}`}
            </p>
          </div>
        ) : (
          <div className="h-full overflow-y-auto overscroll-contain">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 text-2xs uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="w-10 px-3 py-2 text-left font-semibold">#</th>
                  <th scope="col" className="px-2 py-2 text-left font-semibold">Jugador</th>
                  <th scope="col" className="hidden px-2 py-2 text-right font-semibold sm:table-cell">PJ</th>
                  <th scope="col" className="hidden px-2 py-2 text-right font-semibold sm:table-cell">G-P</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">Rating</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Últ.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filas.map(({ it, pos }) => (
                  <tr
                    key={it.playerId}
                    onClick={() => setSelectedPlayer({ id: it.playerId, name: it.playerName || 'Jugador' })}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className={`px-3 py-1.5 font-black tabular-nums ${pos === 1 ? 'text-amber-600' : pos <= 3 ? 'text-slate-700' : 'text-muted'}`}>{pos}</td>
                    <td className="max-w-0 px-2 py-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPlayer({ id: it.playerId, name: it.playerName || 'Jugador' });
                        }}
                        className="block w-full truncate text-left font-semibold text-slate-900 hover:text-brand-600"
                      >
                        {it.playerName || 'Jugador'}
                      </button>
                    </td>
                    <td className="hidden px-2 py-1.5 text-right tabular-nums text-slate-600 sm:table-cell">{it.matchesPlayed}</td>
                    <td className="hidden px-2 py-1.5 text-right tabular-nums text-slate-600 sm:table-cell">
                      {it.wins ?? 0}-{it.losses ?? 0}
                    </td>
                    <td className="px-2 py-1.5 text-right font-black tabular-nums text-slate-900">{Math.round(it.rating)}</td>
                    <td className="px-3 py-1.5 text-right">
                      <Delta v={it.lastDelta} />
                    </td>
                  </tr>
                ))}
                {filas.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-sm text-muted">
                      Nadie coincide con “{busqueda}”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedPlayer && (
        <PlayerRankedHistoryModal
          isOpen={!!selectedPlayer}
          onClose={() => setSelectedPlayer(null)}
          playerId={selectedPlayer.id}
          playerName={selectedPlayer.name}
          modalidad={modalidad}
          categoria={categoria}
          competenciaId={competenciaId}
          scope={scope}
        />
      )}
    </div>
  );
}
