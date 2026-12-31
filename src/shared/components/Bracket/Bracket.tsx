import React, { useMemo } from 'react';
import { Partido } from '../../../features/partidos/services/partidoService';
import { formatFechaPartido } from '../../utils/formatDate';
import { derivarRondas, extraerTercerPuesto, construirEnlaces, esDobleEliminacion, POR_DEFINIR } from './derivarRondas';
import { useConectoresLlave } from './useConectoresLlave';

interface BracketProps {
  matches: Partido[];
  onMatchClick?: (id: string) => void;
  /** Estética "noche de final": fondo oscuro, final dorada, cartel de campeón. Opt-in. */
  epica?: boolean;
}

/** Ganador de la final, si ya se jugó. */
const campeonDe = (matches: Partido[]) => {
  // En doble eliminación también hay una final de ganadores, y la gran final puede ir a desempate.
  const finales = esDobleEliminacion(matches)
    ? matches.filter((m) => m.llave === 'gran_final' && m.estado !== 'cancelado' && (!m.condicional || m.equipoLocal)).sort((a, b) => b.ronda - a.ronda)
    : matches.filter((m) => (m.etapa || '').toLowerCase() === 'final' && m.estado === 'finalizado');
  const final = finales[0];
  if (final?.estado !== 'finalizado') return null;
  const l = final.marcadorLocal ?? 0;
  const v = final.marcadorVisitante ?? 0;
  if (l === v) return null;
  return l > v ? final.equipoLocal : final.equipoVisitante;
};

/** Marco de la llave + cartel de campeón; envuelve la llave (móvil o árbol). */
export const MarcoEpico: React.FC<{ matches: Partido[]; children: React.ReactNode; className?: string }> = ({ matches, children, className = '' }) => {
  const campeon = campeonDe(matches);
  return (
    // Mismo lenguaje que el resto de la página: fondo claro, marca en azul y dorado sobrio para la final.
    // Transparente: se ve el fondo con textura del panel de la competencia.
    <div className={`relative isolate flex h-full flex-col overflow-hidden rounded-xl p-3 text-slate-900 ${className}`}>
      {campeon?.nombre && (
        <div className="mb-2 flex shrink-0 items-center justify-center gap-2 rounded-lg border border-amber-200 bg-amber-50 py-1.5">
          <span className="text-lg" aria-hidden="true">🏆</span>
          <span className="text-2xs font-black uppercase tracking-[0.2em] text-amber-700">Campeón</span>
          <span className="truncate text-sm font-black text-slate-900">{campeon.nombre}</span>
        </div>
      )}
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
};

/** `derivarRondas`/`construirEnlaces` necesitan el id de cada equipo en un campo plano
 * (`equipoLocalId`), no anidado (`equipoLocal.id`). Se arma acá, sin tocar el tipo real de Partido. */
type PartidoConIds = Partido & { equipoLocalId?: string; equipoVisitanteId?: string };
/**
 * La API devuelve los equipos poblados con `_id` (no `id`), y a veces el partido también. Antes se
 * leía sólo `.id`: los ids de equipo quedaban vacíos, no se podía rastrear de qué partido venía
 * cada equipo y los cruces se armaban por orden de lista (cruces ilógicos en el árbol).
 */
const idDe = (x?: { id?: string; _id?: string } | null) => x?.id ?? x?._id;
const conIds = (matches: Partido[]): PartidoConIds[] =>
  matches.map((m) => ({
    ...m,
    id: idDe(m as Partido & { _id?: string }) ?? m.id,
    equipoLocalId: idDe(m.equipoLocal as { id?: string; _id?: string } | undefined),
    equipoVisitanteId: idDe(m.equipoVisitante as { id?: string; _id?: string } | undefined),
  }));

/** Una línea de equipo dentro de un cruce: nombre + marcador, resaltada si ganó. */
const LineaEquipo: React.FC<{ nombre: string; marcador: number | undefined; gano: boolean; epica?: boolean; perdio?: boolean }> = ({ nombre, marcador, gano, epica, perdio }) =>
  epica ? (
    <div className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12px] ${gano ? 'bg-emerald-400/15 font-bold text-white' : perdio ? 'text-white/45 line-through decoration-white/30' : 'text-white/85'}`}>
      <span className="truncate">{nombre}</span>
      <span
        className={`shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-extrabold [font-variant-numeric:tabular-nums] ${
          gano ? 'bg-emerald-400 text-slate-950 shadow-[0_0_10px_rgba(52,211,153,0.6)]' : 'bg-white/10 text-white/70'
        }`}
      >
        {marcador ?? '–'}
      </span>
    </div>
  ) : (
    <div className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-[12px] ${gano ? 'bg-emerald-50 font-bold text-slate-900' : 'text-slate-600'}`}>
      <span className="truncate">{nombre}</span>
      <span
        className={`shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-extrabold [font-variant-numeric:tabular-nums] ${
          gano ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'
        }`}
      >
        {marcador ?? '–'}
      </span>
    </div>
  );

/** Tarjeta de un cruce: dos líneas de equipo, el ganador resaltado. */
const TarjetaCruce = React.forwardRef<HTMLDivElement, { match: PartidoConIds; onClick?: () => void; epica?: boolean; dorada?: boolean }>(({ match, onClick, epica, dorada }, ref) => {
  const localGana = match.estado === 'finalizado' && (match.marcadorLocal ?? 0) > (match.marcadorVisitante ?? 0);
  const visitaGana = match.estado === 'finalizado' && (match.marcadorVisitante ?? 0) > (match.marcadorLocal ?? 0);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onClick) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

  const terminado = match.estado === 'finalizado';
  const enVivo = match.estado === 'en_juego';
  const conMarcador = terminado || enVivo;
  return (
    <div
      ref={ref}
      className={
        epica
          ? `relative z-10 overflow-hidden rounded-lg backdrop-blur transition ${
              dorada
                ? 'bg-gradient-to-br from-amber-500/25 to-slate-900/90 ring-2 ring-amber-400/80 shadow-[0_0_24px_rgba(251,191,36,0.35)]'
                : 'bg-slate-900/80 ring-1 ring-white/15 shadow-lg'
            } ${enVivo ? 'ring-2 ring-red-500 shadow-[0_0_18px_rgba(239,68,68,0.45)]' : ''} ${
              onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:ring-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300' : ''
            }`
          : `relative z-10 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition ${
              onClick ? 'cursor-pointer hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40' : ''
            }`
      }
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={handleKeyDown}
    >
      <div className={epica ? 'divide-y divide-white/10' : 'divide-y divide-slate-100'}>
        <LineaEquipo nombre={match.equipoLocal?.nombre || POR_DEFINIR} marcador={conMarcador ? match.marcadorLocal : undefined} gano={localGana} perdio={terminado && visitaGana} epica={epica} />
        <LineaEquipo nombre={match.equipoVisitante?.nombre || POR_DEFINIR} marcador={conMarcador ? match.marcadorVisitante : undefined} gano={visitaGana} perdio={terminado && localGana} epica={epica} />
      </div>
      <div className={epica ? 'border-t border-white/10 px-2.5 py-1 text-center text-2xs text-white/70' : 'border-t border-slate-100 bg-slate-50/60 px-2.5 py-1 text-center text-2xs text-muted'}>
        {enVivo ? <span className="font-black uppercase tracking-wider text-red-400">● En vivo</span> : match.fecha && match.fechaConfirmada !== false ? formatFechaPartido(match.fecha) : 'Fecha por definir'}
      </div>
    </div>
  );
});

/**
 * Llave para celular (mobile first): una ronda por vez. Arriba, pestañas por ronda (y 3er puesto);
 * abajo, los cruces de esa ronda repartidos en el alto disponible (1 columna hasta 4 cruces, 2 si
 * hay más), sin scroll. Arranca en la primera ronda que todavía tiene partidos sin terminar.
 * Las flechas ‹ › (o deslizar) pasan a la ronda anterior/siguiente.
 */
export const BracketMovil: React.FC<BracketProps> = ({ matches, onMatchClick, epica }) => {
  const matchesConIds = useMemo(() => conIds(matches), [matches]);
  const rondas = useMemo(() => derivarRondas(matchesConIds), [matchesConIds]);
  const tercerPuesto = extraerTercerPuesto(matchesConIds);
  const pestanas = useMemo(
    () => [
      ...rondas.map((r) => ({ id: r.etapa, label: r.label.replace(' de Final', ''), partidos: r.partidos, tercero: false })),
      ...(tercerPuesto ? [{ id: 'tercer_puesto', label: '3er puesto', partidos: [tercerPuesto], tercero: true }] : []),
    ],
    [rondas, tercerPuesto]
  );
  // Primera ronda con partidos sin terminar; si ya terminó todo, la final (última ronda, no el 3er puesto).
  const pendiente = pestanas.findIndex((p) => !p.tercero && p.partidos.some((m) => m.estado !== 'finalizado' && m.estado !== 'cancelado'));
  const ultimaRonda = Math.max(0, pestanas.length - 1 - (tercerPuesto ? 1 : 0));
  const [idx, setIdx] = React.useState<number | null>(null);
  const actual = Math.min(pestanas.length - 1, idx ?? (pendiente >= 0 ? pendiente : ultimaRonda));
  const toque = React.useRef<number | null>(null);
  const tira = React.useRef<HTMLDivElement>(null);

  // Con muchas rondas la elegida puede quedar fuera de la tira: se centra al abrir, al cambiar y al girar el celular.
  React.useEffect(() => {
    const centrar = () => {
      const caja = tira.current;
      const elegida = caja?.children[actual] as HTMLElement | undefined;
      if (!caja || !elegida) return;
      const a = caja.getBoundingClientRect();
      const b = elegida.getBoundingClientRect();
      caja.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
    };
    centrar();
    window.addEventListener('resize', centrar);
    return () => window.removeEventListener('resize', centrar);
  }, [actual, pestanas.length]);

  if (pestanas.length === 0) {
    return <div className="p-8 text-center text-slate-500">No hay partidos de playoff configurados.</div>;
  }
  const ronda = pestanas[actual];
  const ir = (d: number) => setIdx(Math.min(pestanas.length - 1, Math.max(0, actual + d)));
  const columnas = ronda.partidos.length > 4 ? 'grid-cols-2' : 'grid-cols-1';

  return (
    <div className="flex h-full flex-col gap-2">
      <div ref={tira} role="tablist" aria-label="Rondas" className={`flex shrink-0 gap-1 overflow-x-auto rounded-lg p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${epica ? 'bg-white/10' : 'bg-slate-100'}`}>
        {pestanas.map((p, i) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={i === actual}
            onClick={() => setIdx(i)}
            className={`flex-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-bold uppercase tracking-wide transition ${
              i === actual
                ? p.tercero || p.id === 'final'
                  ? 'bg-amber-400 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.5)]'
                  : epica
                    ? 'bg-white text-slate-950'
                    : 'bg-white text-slate-900 shadow-sm'
                : epica
                  ? 'text-white/70'
                  : 'text-slate-600'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div
        className="relative min-h-0 flex-1"
        onTouchStart={(e) => (toque.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (toque.current == null) return;
          const dx = e.changedTouches[0].clientX - toque.current;
          toque.current = null;
          if (Math.abs(dx) > 50) ir(dx < 0 ? 1 : -1);
        }}
      >
        <div className={`grid h-full content-evenly gap-2 ${columnas}`} role="tabpanel" aria-label={ronda.label}>
          {ronda.partidos.map((m) => (
            <TarjetaCruce
              key={m.id}
              match={m}
              epica={epica}
              dorada={epica && (ronda.id === 'final' || ronda.tercero)}
              onClick={onMatchClick ? () => onMatchClick(m.id) : undefined}
            />
          ))}
        </div>
      </div>
      <div className={`flex shrink-0 items-center justify-between pr-12 text-xs lg:pr-0 ${epica ? 'text-white/70' : 'text-muted'}`}>
        <button type="button" onClick={() => ir(-1)} disabled={actual === 0} className="rounded px-2 py-1 font-semibold disabled:opacity-30">
          ‹ {actual > 0 ? pestanas[actual - 1].label : ''}
        </button>
        <span>
          {actual + 1} / {pestanas.length}
        </span>
        <button type="button" onClick={() => ir(1)} disabled={actual === pestanas.length - 1} className="rounded px-2 py-1 font-semibold disabled:opacity-30">
          {actual < pestanas.length - 1 ? pestanas[actual + 1].label : ''} ›
        </button>
      </div>
    </div>
  );
};

/**
 * Árbol de la llave: el camino hacia el campeón. A la izquierda los equipos de la primera ronda;
 * cada par se une en un NODO (el partido) y del nodo sale el ganador hacia la ronda siguiente,
 * hasta el campeón a la derecha. Los que quedan en el camino se ven atenuados.
 * - Cada nodo es el partido: muestra el resultado (o "vs"), brilla si es la final o si está en
 *   vivo, y al tocarlo abre el partido.
 * - Se dibuja al tamaño exacto del contenedor (sin scroll): la primera columna es más ancha para
 *   los nombres; en las rondas siguientes manda el escudo y el nombre se trunca.
 */
const EscudoMini: React.FC<{ nombre?: string; src?: string }> = ({ nombre, src }) =>
  src ? (
    <img src={src} alt="" className="h-4 w-4 shrink-0 rounded-full bg-white object-cover" />
  ) : (
    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200 text-2xs font-black leading-none text-slate-700" aria-hidden="true">
      {(nombre || '?').charAt(0).toUpperCase()}
    </span>
  );

export const ArbolLlave: React.FC<BracketProps> = ({ matches, onMatchClick }) => {
  const matchesConIds = useMemo(() => conIds(matches), [matches]);
  const rondas = useMemo(() => derivarRondas(matchesConIds), [matchesConIds]);
  const enlaces = useMemo(() => construirEnlaces(rondas), [rondas]);
  const tercerPuesto = extraerTercerPuesto(matchesConIds);
  const caja = React.useRef<HTMLDivElement>(null);
  const [tam, setTam] = React.useState({ w: 0, h: 0 });
  React.useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => setTam({ w: el.clientWidth, h: el.clientHeight });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (rondas.length === 0) {
    return <div className="p-8 text-center text-muted">No hay partidos de playoff configurados.</div>;
  }

  const { w: W, h: H } = tam;
  const R = rondas.length;
  /**
   * Llave simétrica, pensada desde la final: la final en el centro y, hacia cada lado, las rondas
   * anteriores hasta la primera (la mitad de los cruces a la izquierda, la otra mitad a la derecha,
   * en espejo). Los nombres van sólo en los dos bordes; adentro se sigue la línea.
   */
  const S = R - 1; // rondas antes de la final, por lado
  type Lado = 'izq' | 'der';
  const pesosLado = S > 0 ? [2.4, ...Array(Math.max(0, S - 1)).fill(0.75)] : [2.4];
  const anchoLadoPeso = pesosLado.reduce((a, b) => a + b, 0);
  const PESO_CENTRO = 1.8;
  const u = W / (2 * anchoLadoPeso + PESO_CENTRO);
  const inicioCol = (c: number) => u * pesosLado.slice(0, c).reduce((a, b) => a + b, 0);
  const anchoCol = (c: number) => u * pesosLado[c];
  const xLado = (lado: Lado, off: number) => (lado === 'izq' ? off : W - off);
  const xCentro = W / 2;
  const offNodo = (c: number) => inicioCol(c) + anchoCol(c) * (c === 0 ? 0.93 : 0.6);
  const offFinNombre = anchoCol(0) * 0.74;
  const anchoNombre = anchoCol(0) * 0.72;
  /**
   * Layout por árbol, desde la final hacia afuera: cada partido toma la altura promedio de sus dos
   * entradas; una entrada es el partido anterior del que vino el equipo, o una HOJA si el equipo
   * entró directo en esa ronda (pasó de ronda sin jugar, o arranca ahí). Cada hoja ocupa su propia
   * fila en el borde, así un equipo que pasó directo a cuartos no se pisa con los de octavos.
   * Lado izquierdo = el camino del local de la final; derecho = el del visitante.
   */
  const final = rondas[R - 1].partidos[0];
  const indice = new Map<string, { m: PartidoConIds; c: number }>();
  rondas.slice(0, S).forEach((ronda, c) => ronda.partidos.forEach((m) => indice.set(m.id, { m, c })));
  const hayEnlaces = [...enlaces.values()].some((e) => e.padreLocalId || e.padreVisitanteId);
  const padresDe = (m: PartidoConIds, c: number): [string | undefined, string | undefined] => {
    if (hayEnlaces) {
      const e = enlaces.get(m.id);
      return [e?.padreLocalId, e?.padreVisitanteId];
    }
    // Sin ids de equipos para rastrear: emparejamiento por orden (2i, 2i+1).
    if (c === 0) return [undefined, undefined];
    const prev = rondas[c - 1].partidos;
    const i = rondas[c].partidos.indexOf(m);
    return [prev[2 * i]?.id, prev[2 * i + 1]?.id];
  };
  const esPartidoPrevio = (id?: string) => !!id && indice.has(id);
  const contarHojas = (id: string): number => {
    const { m, c } = indice.get(id)!;
    return padresDe(m, c).reduce((n, p) => n + (esPartidoPrevio(p) ? contarHojas(p!) : 1), 0);
  };
  const [raizIzq, raizDer] = final && S > 0 ? padresDe(final, S) : [undefined, undefined];
  const hojasIzq = esPartidoPrevio(raizIzq) ? contarHojas(raizIzq!) : 1;
  const hojasDer = esPartidoPrevio(raizDer) ? contarHojas(raizDer!) : 1;
  const maxHojas = Math.max(1, hojasIzq, hojasDer);
  const altoFila = H / maxHojas;

  type Nodo = { m: PartidoConIds; c: number; lado: Lado; yA: number; yB: number; y: number; hojaA: boolean; hojaB: boolean };
  type Hoja = { m: PartidoConIds; lado: Lado; rol: 'local' | 'visitante'; y: number };
  const nodos: Nodo[] = [];
  const hojas: Hoja[] = [];
  const ubicar = (id: string, lado: Lado, fila: { n: number }): number => {
    const { m, c } = indice.get(id)!;
    const [pA, pB] = padresDe(m, c);
    const entrada = (p: string | undefined, rol: 'local' | 'visitante') => {
      if (esPartidoPrevio(p)) return ubicar(p!, lado, fila);
      const y = (fila.n++ + 0.5) * altoFila;
      hojas.push({ m, lado, rol, y });
      return y;
    };
    const yA = entrada(pA, 'local');
    const yB = entrada(pB, 'visitante');
    const y = (yA + yB) / 2;
    nodos.push({ m, c, lado, yA, yB, y, hojaA: !esPartidoPrevio(pA), hojaB: !esPartidoPrevio(pB) });
    return y;
  };
  // Cada lado centrado en el alto, aunque tenga menos hojas que el otro.
  const ladoRaiz = (raiz: string | undefined, lado: Lado, cantHojas: number, rol: 'local' | 'visitante') => {
    const fila = { n: (maxHojas - cantHojas) / 2 };
    if (esPartidoPrevio(raiz)) return { y: ubicar(raiz!, lado, fila), directo: false };
    // El finalista llegó directo a la final (o la llave es sólo la final): hoja en el borde.
    const y = (fila.n + 0.5) * altoFila;
    if (final) hojas.push({ m: final, lado, rol, y });
    return { y, directo: true };
  };
  const izq = ladoRaiz(raizIzq, 'izq', hojasIzq, 'local');
  const der = ladoRaiz(raizDer, 'der', hojasDer, 'visitante');
  const yFinalIzq = izq.y;
  const yFinalDer = der.y;
  const yFinal = (yFinalIzq + yFinalDer) / 2;
  const localEsIzq = true;
  const ganadorDe = (m: PartidoConIds) =>
    m.estado === 'finalizado' && (m.marcadorLocal ?? 0) !== (m.marcadorVisitante ?? 0)
      ? (m.marcadorLocal ?? 0) > (m.marcadorVisitante ?? 0)
        ? 'local'
        : 'visitante'
      : null;
  const campeon = final ? (ganadorDe(final) === 'local' ? final.equipoLocal : ganadorDe(final) === 'visitante' ? final.equipoVisitante : null) : null;
  // Paleta de la página: azul de marca para quien avanza, dorado sobrio para la final, gris para el resto.
  const ORO = '#d97706'; // amber-600
  const VERDE = '#2b45db'; // brand-600 (el "ganador" sigue la marca)
  const TENUE = '#b4bfcd'; // entre slate-300 y slate-400: eliminados, apagados pero visibles sobre el fondo claro
  const NEUTRO = '#94a3b8'; // slate-400

  return (
    <div ref={caja} className="relative h-full w-full select-none">
      {W > 0 && H > 0 && (
        <>
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            {nodos.map(({ m, c, lado, yA, yB, y, hojaA, hojaB }) => {
              // Entrada que es hoja (nombre en el borde): la línea arranca donde termina el nombre,
              // aunque el partido sea de una ronda interior. Entrada que viene de un partido previo:
              // sigue de corrido desde ese nodo (se sigue la línea verde).
              const x = (off: number) => xLado(lado, off);
              const desdeA = hojaA ? offFinNombre : inicioCol(c);
              const desdeB = hojaB ? offFinNombre : inicioCol(c);
              const g = ganadorDe(m);
              const colorLado = (l: 'local' | 'visitante') => (g === l ? VERDE : g ? TENUE : NEUTRO);
              return (
                <g key={m.id}>
                  <path d={`M ${x(desdeA)} ${yA} H ${x(offNodo(c))} V ${y}`} fill="none" stroke={colorLado('local')} strokeWidth={g === 'local' ? 2.5 : 1.5} />
                  <path d={`M ${x(desdeB)} ${yB} H ${x(offNodo(c))} V ${y}`} fill="none" stroke={colorLado('visitante')} strokeWidth={g === 'visitante' ? 2.5 : 1.5} />
                  {c < S - 1 && (
                    <path d={`M ${x(offNodo(c))} ${y} H ${x(inicioCol(c + 1))}`} fill="none" stroke={g ? VERDE : NEUTRO} strokeWidth={g ? 2.5 : 1.5} />
                  )}
                </g>
              );
            })}

            {/* Hacia la final: de cada semifinal (o de cada nombre, si la llave es sólo la final) al centro. */}
            {final &&
              (['izq', 'der'] as const).map((lado) => {
                const g = ganadorDe(final);
                const ladoGanador = g ? ((g === 'local') === localEsIzq ? 'izq' : 'der') : null;
                const directo = lado === 'izq' ? izq.directo : der.directo;
                const desde = directo ? offFinNombre : offNodo(S - 1);
                const yDesde = lado === 'izq' ? yFinalIzq : yFinalDer;
                const xHasta = lado === 'izq' ? xCentro - 16 : xCentro + 16;
                const color = ladoGanador === lado ? ORO : ladoGanador ? TENUE : NEUTRO;
                return (
                  <path
                    key={`final-${lado}`}
                    d={`M ${xLado(lado, desde)} ${yDesde} H ${xHasta} V ${yFinal}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={ladoGanador === lado ? 3 : 1.5}
                  />
                );
              })}
          </svg>

          {/* Nombres sólo en los bordes (primera ronda); adentro, quién avanza se lee siguiendo la línea. */}
          {hojas
            .map((h) => ({ ...h, eq: h.rol === 'local' ? h.m.equipoLocal : h.m.equipoVisitante }))
            .map(({ m, lado, eq, y, rol }) => {
            const g = ganadorDe(m);
            const nombre = eq?.nombre || POR_DEFINIR;
            return (
              <div
                key={`${m.id}-${rol}`}
                title={nombre}
                className={`absolute flex -translate-y-1/2 items-center gap-1 text-2xs leading-none ${lado === 'der' ? 'flex-row-reverse text-right' : ''} ${
                  g === rol ? 'font-bold text-slate-900' : g ? 'text-muted line-through decoration-slate-300' : 'text-slate-700'
                }`}
                style={{ left: lado === 'izq' ? 2 : W - 2 - anchoNombre, top: y, width: anchoNombre }}
              >
                <EscudoMini nombre={nombre} src={(eq as { escudo?: string } | undefined)?.escudo} />
                <span className="min-w-0 truncate">{nombre}</span>
              </div>
            );
          })}

          {/* Nodos = partidos: resultado y acceso al partido. La final, en el centro. */}
          {[...nodos.map((n) => ({ ...n, esFinal: false })), ...(final ? [{ m: final, c: S, lado: 'izq' as Lado, yA: 0, yB: 0, y: yFinal, esFinal: true }] : [])].map(({ m, c, lado, y, esFinal }) => {
            const g = ganadorDe(m);
            const vivo = m.estado === 'en_juego';
            const texto = m.estado === 'finalizado' || vivo ? `${m.marcadorLocal ?? 0}-${m.marcadorVisitante ?? 0}` : 'vs';
            return (
              <button
                key={`nodo-${m.id}`}
                type="button"
                onClick={onMatchClick ? () => onMatchClick(m.id) : undefined}
                title={`${m.equipoLocal?.nombre ?? POR_DEFINIR} vs ${m.equipoVisitante?.nombre ?? POR_DEFINIR}${m.fecha && m.fechaConfirmada !== false ? ` · ${formatFechaPartido(m.fecha)}` : ''}`}
                aria-label={`Ver partido ${m.equipoLocal?.nombre ?? 'equipo por definir'} contra ${m.equipoVisitante?.nombre ?? 'equipo por definir'}`}
                className={`absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full px-1.5 text-2xs font-black tabular-nums transition hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                  vivo
                    ? 'h-6 min-w-6 bg-red-600 text-white shadow-sm'
                    : esFinal
                      ? 'h-7 min-w-7 bg-amber-500 text-white shadow-sm ring-2 ring-amber-100'
                      : g
                        ? 'h-6 min-w-6 bg-brand-600 text-white shadow-sm'
                        : 'h-6 min-w-6 bg-white text-slate-600 ring-1 ring-slate-300'
                }`}
                style={{ left: esFinal ? xCentro : xLado(lado, offNodo(c)), top: y }}
              >
                {texto}
              </button>
            );
          })}

          {/* Campeón arriba de la final, en el centro. */}
          {final && (
            <div
              className="absolute flex -translate-x-1/2 flex-col items-center gap-0.5 text-center"
              style={{ left: xCentro, top: Math.max(0, yFinal - 58), width: u * PESO_CENTRO + 40 }}
            >
              <span className="text-xl leading-none" aria-hidden="true">🏆</span>
              {campeon?.nombre ? (
                <span className="flex max-w-full items-center gap-1 text-xs font-black text-amber-700" title={campeon.nombre}>
                  <EscudoMini nombre={campeon.nombre} src={(campeon as { escudo?: string }).escudo} />
                  <span className="min-w-0 truncate">{campeon.nombre}</span>
                </span>
              ) : (
                <span className="text-2xs font-bold uppercase tracking-wider text-muted">Final</span>
              )}
            </div>
          )}

          {tercerPuesto && (
            <button
              type="button"
              onClick={onMatchClick ? () => onMatchClick(tercerPuesto.id) : undefined}
              className="absolute -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-2 py-1 text-2xs font-bold text-amber-700 ring-1 ring-amber-200 hover:bg-amber-50"
              style={{ left: xCentro, top: Math.min(H - 24, yFinal + 26) }}
            >
              3er puesto ·{' '}
              {tercerPuesto.estado === 'finalizado' ? `${tercerPuesto.marcadorLocal ?? 0}-${tercerPuesto.marcadorVisitante ?? 0}` : 'vs'}
            </button>
          )}
        </>
      )}
    </div>
  );
};

export const Bracket: React.FC<BracketProps> = ({ matches, onMatchClick, epica }) => {
  const matchesConIds = useMemo(() => conIds(matches), [matches]);
  const rondas = useMemo(() => derivarRondas(matchesConIds), [matchesConIds]);
  const tercerPuesto = extraerTercerPuesto(matchesConIds);
  // De qué partido de la ronda anterior salió cada equipo — lo que conecta la llave como árbol
  // en vez de columnas sueltas. Ver el comentario de `useConectoresLlave` sobre por qué esto se
  // MIDE después de pintar en vez de calcularse a mano.
  const enlaces = useMemo(() => construirEnlaces(rondas), [rondas]);
  const { containerRef, registrarTarjeta, conectores } = useConectoresLlave(enlaces);

  if (rondas.length === 0 && !tercerPuesto) {
    return (
      <div className="text-center p-8 text-slate-500">
        No hay partidos de playoff configurados con etapas estándar (Octavos, Cuartos, Semifinal, Final).
      </div>
    );
  }

  return (
    <div className="overflow-x-auto pb-2">
      <div ref={containerRef} className="relative flex min-w-max gap-6">
        {/* Las líneas de la llave: un partido conectado con el que le dio cada uno de sus dos
            equipos. Sin esto son columnas sueltas; con esto se lee como un árbol que termina en
            la final. */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          {conectores.map((c) => {
            const xMedio = c.x1 + (c.x2 - c.x1) / 2;
            return (
              <path
                key={c.id}
                d={`M ${c.x1} ${c.y1} C ${xMedio} ${c.y1}, ${xMedio} ${c.y2}, ${c.x2} ${c.y2}`}
                fill="none"
                stroke={epica ? 'rgba(251,191,36,0.45)' : '#cbd5e1'}
                strokeWidth={2}
              />
            );
          })}
        </svg>
        {rondas.map((ronda) => (
          <div key={ronda.etapa} className="flex min-w-[176px] flex-1 flex-col">
            <h3
              className={`mb-3 rounded-md py-1.5 text-center text-2xs font-extrabold uppercase tracking-wide ${
                epica
                  ? ronda.etapa === 'final'
                    ? 'bg-amber-400 text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.5)]'
                    : 'bg-white/10 text-white/80'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {ronda.etapa === 'final' && epica ? '🏆 ' : ''}
              {ronda.label}
            </h3>
            <div className="flex flex-1 flex-col justify-around gap-3">
              {ronda.partidos.map((match) => (
                <TarjetaCruce
                  key={match.id}
                  match={match}
                  epica={epica}
                  dorada={epica && ronda.etapa === 'final'}
                  ref={registrarTarjeta(match.id)}
                  onClick={onMatchClick ? () => onMatchClick(match.id) : undefined}
                />
              ))}
            </div>
          </div>
        ))}

        {/* El tercer puesto va aparte: es un partido en paralelo a la final, no la ronda que
            sigue después. Antes esta pantalla no lo mostraba en absoluto. */}
        {tercerPuesto && (
          <div className="flex min-w-[176px] flex-1 flex-col">
            <h3 className="mb-3 rounded-md bg-amber-100 py-1.5 text-center text-2xs font-extrabold uppercase tracking-wide text-amber-700">
              3er Puesto
            </h3>
            <div className="flex flex-1 flex-col justify-around gap-3">
              <TarjetaCruce match={tercerPuesto} epica={epica} onClick={onMatchClick ? () => onMatchClick(tercerPuesto.id) : undefined} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
