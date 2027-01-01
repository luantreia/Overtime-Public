import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { etiquetaTemporada, RankedService, temporadaEnCurso, type LeaderboardItem } from '../../competencias/services/rankedService';
import { CompetenciaService, type Competencia } from '../../competencias/services/competenciaService';
import { agruparCompetencias, porEstado } from '../../competencias/utils/agruparCompetencias';
import { PlayerRankedHistoryModal } from '../../competencias/components/PlayerRankedHistoryModal';
import { type RankingScope } from '../../competencias/components/RankingCardHeader';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { TablaRanking } from '../components/TablaRanking';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { ErrorMessage } from '../../../shared/components/ErrorMessage';
import { codigoSoporteDe } from '../../../shared/utils/codigoSoporte';

/**
 * Ranking en una sola vista (sin scroll de página): título + buscador en una línea, ámbitos
 * (Global y cada competencia ranked) como chips, filtros compactos y la lista con scroll propio.
 * Todo el estado vive en la URL para poder compartir un ranking puntual:
 *   /ranking?modalidad=Cloth&categoria=Mixto            → global, última temporada con tabla
 *   /ranking?competencia=<id>&temporada=2027-Q1         → una competencia en una temporada
 * Las LoD con varias categorías (LoD Moran: Foam y Cloth) van en un solo chip; 'competencia' es la
 * categoría que se mira y se cambia con los mismos botones que en global.
 *   /ranking?temporada=historico                        → todos los partidos, sin reinicio
 */

// Para figurar hace falta al menos un partido rankeado: el backend guarda filas con 0 PJ.
const MIN_PARTIDOS = 1;

const HISTORICO = 'historico';
const MODALIDADES = ['Foam', 'Cloth'] as const;
const CATEGORIAS = ['Libre', 'Masculino', 'Femenino', 'Mixto'] as const;
type Modalidad = (typeof MODALIDADES)[number];
type Categoria = (typeof CATEGORIAS)[number];

const leer = <T extends string>(valor: string | null, opciones: readonly T[], porDefecto: T): T =>
  (opciones as readonly string[]).includes(valor ?? '') ? (valor as T) : porDefecto;
const capitalizar = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '');

const modalidadDe = (c: Competencia) => capitalizar(c.modalidad) || 'Foam';
const categoriaDe = (c: Competencia) => capitalizar(c.categoria) || 'Libre';
/** La categoría de una LoD que más se parece a lo que se está mirando. */
const masParecida = (categorias: Competencia[], modalidad: string, categoria: string) => {
  const mismas = categorias.filter((c) => modalidadDe(c) === modalidad);
  return mismas.find((c) => categoriaDe(c) === categoria) ?? mismas[0] ?? categorias.find((c) => categoriaDe(c) === categoria) ?? categorias[0];
};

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


export default function RankingGlobalPage() {
  usePageTitle('Ranking ELO de dodgeball', {
    description: 'Ranking ELO de jugadores de dodgeball en foam y cloth: rating, partidos jugados, victorias y derrotas según los partidos rankeados.',
  });
  const [params, setParams] = useSearchParams();
  const competenciaId = params.get('competencia') ?? '';
  // La temporada del ranking es un cuarto del año ('2027-Q1'), el mismo para todas las competencias.
  const temporadaUrl = params.get('temporada') ?? '';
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
  const rankeds = useMemo(
    () => agruparCompetencias(competencias.filter((c) => c.rankedEnabled && c.estado !== 'cancelada')).sort(porEstado),
    [competencias],
  );
  const lodActual = rankeds.find((r) => r.categorias.some((c) => c.id === competenciaId)) ?? null;
  const compActual = lodActual?.categorias.find((c) => c.id === competenciaId) ?? null;

  // Una competencia tiene una sola tabla; en global hay una por modalidad y categoría.
  const deTabla = competenciaId ? {} : { modalidad: modalidadGlobal, categoria: categoriaGlobal };
  const { data: temporadas = [], isPending: buscandoTemporadas } = useQuery({
    queryKey: ['ranking-temporadas', competenciaId || 'global', deTabla],
    queryFn: () => RankedService.getTemporadas(competenciaId || undefined, deTabla),
    staleTime: 1000 * 60 * 5,
  });
  // Sin temporada en la URL se abre la última con tabla: la que recién empieza está vacía. '' es el histórico.
  const enCurso = temporadaEnCurso();
  const elegida = temporadaUrl === HISTORICO || /^\d{4}-Q[1-4]$/.test(temporadaUrl);
  const conDatos = temporadas.filter((t) => t.conDatos !== false).map((t) => t._id).sort();
  const temporadaId = !elegida ? conDatos[conDatos.length - 1] ?? enCurso : temporadaUrl === HISTORICO ? '' : temporadaUrl;
  const empezoOtra = !elegida && !buscandoTemporadas && temporadaId < enCurso;
  // La elegida siempre figura, aunque en este ámbito no tenga partidos.
  const nombrar = (t: string) => t && `${t.slice(5)} ${t.slice(0, 4)}`;
  const nombreTemporada = nombrar(temporadaId);
  const opciones = temporadas.map(({ _id, nombre }) => ({ _id, nombre }));
  if (temporadaId && !opciones.some((o) => o._id === temporadaId)) opciones.push({ _id: temporadaId, nombre: nombreTemporada });
  opciones.sort((a, b) => b._id.localeCompare(a._id));

  // En una competencia, modalidad y categoría son las de la competencia.
  const modalidad = compActual ? modalidadDe(compActual) : modalidadGlobal;
  const categoria = compActual ? categoriaDe(compActual) : categoriaGlobal;
  // Sólo las que tiene esta LoD: las categorías, dentro de la modalidad elegida.
  const categoriasLod = lodActual?.categorias ?? [];
  const modalidadesLod = MODALIDADES.filter((m) => categoriasLod.some((c) => modalidadDe(c) === m));
  const ramasLod = CATEGORIAS.filter((r) => categoriasLod.some((c) => modalidadDe(c) === modalidad && categoriaDe(c) === r));
  const verCategoria = (m: string, r: string) => setParam({ competencia: masParecida(categoriasLod, m, r).id });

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
    enabled: (!competenciaId || Boolean(compActual)) && (elegida || !buscandoTemporadas),
  });
  const leaderboard: LeaderboardItem[] = data?.items ?? [];
  const q = busqueda.trim().toLowerCase();
  // El buscador busca jugadores (en la lista) y competencias ranked (en la cinta), a la vez.
  // La competencia elegida siempre queda visible aunque no coincida.
  const rankedsVisibles = q
    ? rankeds.filter((r) => r.id === lodActual?.id || [r.nombre, ...r.categorias.flatMap((c) => [c.nombre, c.organizacion?.nombre ?? ''])].some((n) => n.toLowerCase().includes(q)))
    : rankeds;
  // La posición es la del ranking completo, aunque se filtre por nombre.

  const scope: RankingScope = compActual
    ? temporadaId
      ? {
          tipo: 'competencia-temporada',
          competenciaNombre: compActual.nombre,
          temporadaNombre: nombreTemporada,
          organizacionNombre: compActual.organizacion?.nombre,
          modalidad,
        }
      : { tipo: 'competencia', competenciaNombre: compActual.nombre, organizacionNombre: compActual.organizacion?.nombre, modalidad }
    : { tipo: 'global', categoria, modalidad, temporadaNombre: nombreTemporada || undefined };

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
          onClick={() => setParam({ competencia: null, modalidad, categoria })}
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
              const activo = lodActual?.id === c.id;
              const img = c.foto || c.categorias[0].organizacion?.logo;
              return (
                <button
                  key={`${c.id}-${copia ? 'b' : 'a'}`}
                  type="button"
                  onClick={() => !activo && setParam({ competencia: masParecida(c.categorias, modalidad, categoria).id })}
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
                  {c.variante === 'en_curso' && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-label="en curso" />}
                </button>
              );
            }}
          />
        ) : (
          q && <span className="text-xs text-muted">Ninguna competencia ranked coincide.</span>
        )}
      </div>

      {/* Filtros: modalidad, categoría y temporada. En una LoD, lo que tiene una sola opción va como texto. */}
      <div className="flex flex-wrap items-center gap-2">
        {compActual ? (
          <>
            {modalidadesLod.length > 1 && (
              <Segmentado etiqueta="Modalidad" opciones={modalidadesLod} valor={modalidad as Modalidad} onCambio={(m) => verCategoria(m, categoria)} />
            )}
            {ramasLod.length > 1 && (
              <Segmentado etiqueta="Categoría" opciones={ramasLod} valor={categoria as Categoria} onCambio={(r) => verCategoria(modalidad, r)} />
            )}
            {(modalidadesLod.length < 2 || ramasLod.length < 2) && (
              <span className="text-xs font-semibold text-slate-600">
                {[modalidadesLod.length < 2 && modalidad, ramasLod.length < 2 && categoria].filter(Boolean).join(' · ')}
              </span>
            )}
            <Link
              to={`/competencias/${compActual.id}`}
              className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Ver competencia →
            </Link>
          </>
        ) : (
          <>
            <Segmentado etiqueta="Modalidad" opciones={MODALIDADES} valor={modalidadGlobal} onCambio={(v) => setParam({ modalidad: v })} />
            <Segmentado etiqueta="Categoría" opciones={CATEGORIAS} valor={categoriaGlobal} onCambio={(v) => setParam({ categoria: v })} />
          </>
        )}
        {opciones.length > 0 && (
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="sr-only sm:not-sr-only">Temporada</span>
            <select
              value={temporadaId}
              onChange={(e) => setParam({ temporada: e.target.value || HISTORICO })}
              className="rounded-lg border border-slate-300 bg-white py-1 pl-2 pr-7 text-xs"
            >
              <option value="">Histórico</option>
              {opciones.map((o) => (
                <option key={o._id} value={o._id}>
                  {etiquetaTemporada(o)}
                </option>
              ))}
            </select>
          </label>
        )}
        {!isPending && leaderboard.length > 0 && (
          <span className="ml-auto text-2xs text-muted">{leaderboard.length} jugadores</span>
        )}
      </div>

      {empezoOtra && (
        <p role="status" className="text-xs text-slate-600">
          Empezó {nombrar(enCurso)} y todavía no hay partidos. Ésta es la última tabla, {nombreTemporada}.
        </p>
      )}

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
        ) : (
          <div className="h-full overflow-y-auto overscroll-contain">
            <TablaRanking
              items={leaderboard}
              cargando={isPending}
              filtro={busqueda}
              vacio={`Sin jugadores rankeados en ${compActual ? compActual.nombre : `${modalidad} · ${categoria}`}${temporadaId ? ` en ${nombreTemporada}. Elegí Histórico para ver todos los partidos.` : ''}`}
              onJugador={setSelectedPlayer}
            />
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
          seasonId={temporadaId || undefined}
          scope={scope}
        />
      )}
    </div>
  );
}
