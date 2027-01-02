import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowPathIcon,
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
  ShareIcon,
  SignalIcon,
  SpeakerWaveIcon,
  SpeakerXMarkIcon,
  TvIcon,
} from '@heroicons/react/24/solid';
import { fetchWithAuth } from '../../../utils/apiClient';
import { cargarYoutubeIframeApi, type YTPlayer } from '../../../shared/utils/youtubeIframeApi';
import { grilla, nombreCompetencia, videosDelCanal, type CanalTv, type Emision, type VideoTv, type VivoTv } from '../programacion';
import EnVivo from '../components/EnVivo';
import ChatTv from '../components/ChatTv';
import BotonMeGusta from '../components/BotonMeGusta';
import MiniaturaVideo, { resultadoDe } from '../components/MiniaturaVideo';
import { usePresenciaTv } from '../usePresenciaTv';
import { useContarReproduccion, useInteraccionTv } from '../useInteraccionTv';
import { codigoSoporteDe } from '../../../shared/utils/codigoSoporte';

/**
 * Overtime TV.
 *
 * - **En vivo**: una grilla igual para todos según el reloj (ver `programacion.ts`). No se puede
 *   pausar, adelantar ni saltear; al volver de otra página seguís donde va la emisión. Lo único
 *   que se permite es la repetición: los últimos 10 segundos en cámara lenta.
 * - **On demand** (`?ver=<partidoId>`): cualquier partido del catálogo desde el principio, con
 *   controles normales. La posición se recuerda en la sesión, y al terminar vuelve al vivo.
 */

const SEGUNDOS_REPETICION = 10;
const VELOCIDAD_REPETICION = 0.5;
const TOLERANCIA_DESFASE_S = 4;
const AVISO_PROXIMO_MS = 20_000;

interface CatalogoTv {
  items: VideoTv[];
  /** Canales de Overtime-Admin. Vacío = un canal por competencia. */
  canales: CanalTv[];
  /** Diferencia entre el reloj del servidor y el local, para que todos vean el mismo segundo. */
  desfase: number;
}

const hora = (ms: number) => new Date(ms).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fechaCorta = (f?: string) =>
  f ? new Date(f).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const esPartido = (v: VideoTv) => v.partidoId !== null;
const titulo = (v: VideoTv) =>
  (esPartido(v) ? `${v.equipoLocal?.nombre ?? 'Local'} vs ${v.equipoVisitante?.nombre ?? 'Visitante'}` : v.titulo || 'Video') +
  (v.parte ? ` · Parte ${v.parte.n}/${v.parte.de}` : '');
const subtitulo = (v: VideoTv) =>
  (esPartido(v) ? [nombreCompetencia(v), v.fase?.nombre, fechaCorta(v.fecha)] : [v.competencia?.nombre]).filter(Boolean).join(' · ');
/** El nombre accesible de la tarjeta: la miniatura es decorativa, así que el resultado va acá. */
const tituloConResultado = (v: VideoTv) => [titulo(v), resultadoDe(v)?.join(' a ')].filter(Boolean).join(', ');
const claveVod = (id: string) => `tv-vod-${id}`;
/** On demand: por dónde iba, guardado como "<parte>:<segundo>" (o sólo el segundo, de antes de las partes). */
const leerVod = (id: string): { parte: number; segundo: number } => {
  const [a, b] = (sessionStorage.getItem(claveVod(id)) || '').split(':');
  return b === undefined ? { parte: 0, segundo: Number(a) || 0 } : { parte: Number(a) || 0, segundo: Number(b) || 0 };
};
/** La parte `i` de un item (o el item entero si no está en partes). */
const parteDe = (v: VideoTv, i: number) => v.partes?.[i] ?? { videoId: v.videoId, inicio: v.inicio, duracion: v.duracion };

const Escudo: React.FC<{ src?: string; nombre: string }> = ({ src, nombre }) =>
  src ? (
    <img src={src} alt="" className="h-8 w-8 rounded-full bg-white object-contain" />
  ) : (
    <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 text-xs font-bold">
      {nombre.slice(0, 2).toUpperCase()}
    </span>
  );

/** Escudo + nombre; si el equipo tiene ficha, todo el bloque lleva a ella. */
const LadoEquipo: React.FC<{ equipo?: VideoTv['equipoLocal']; fallback: string; invertido?: boolean }> = ({
  equipo,
  fallback,
  invertido,
}) => {
  const nombre = equipo?.nombre ?? fallback;
  const clase = `flex min-w-0 flex-1 items-center gap-2 ${invertido ? 'flex-row-reverse text-right' : ''}`;
  const contenido = (
    <>
      <Escudo src={equipo?.escudo} nombre={nombre} />
      <span className="truncate font-semibold">{nombre}</span>
    </>
  );
  return equipo?._id ? (
    <Link to={`/equipos/${equipo._id}`} className={`${clase} rounded hover:underline`} title={`Ver ${nombre}`}>
      {contenido}
    </Link>
  ) : (
    <div className={clase}>{contenido}</div>
  );
};

const Marcador: React.FC<{ video: VideoTv; mostrarResultado: boolean }> = ({ video, mostrarResultado }) => {
  if (!esPartido(video)) return <p className="truncate text-center font-semibold">{titulo(video)}</p>;
  const hay = mostrarResultado && typeof video.marcadorLocal === 'number' && typeof video.marcadorVisitante === 'number';
  return (
    <div className="flex min-w-0 items-center gap-3">
      <LadoEquipo equipo={video.equipoLocal} fallback="Local" />
      <span className="shrink-0 font-bold tabular-nums text-brand-300">
        {hay ? `${video.marcadorLocal} – ${video.marcadorVisitante}` : 'vs'}
      </span>
      <LadoEquipo equipo={video.equipoVisitante} fallback="Visitante" invertido />
    </div>
  );
};

const BotonIcono: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', ...props }) => (
  <button
    type="button"
    className={`flex h-11 w-10 items-center justify-center rounded-lg sm:w-11 hover:bg-white/10 disabled:opacity-40 ${className}`}
    {...props}
  />
);

// --- Catálogo estilo streaming (paso 1 del rediseño: Netflix/Prime/Spotify) ----------------
const mirandoTexto = (n: number) => `${n.toLocaleString('es-AR')} mirando`;
const reproduccionesTexto = (n: number) => (n === 1 ? '1 reproducción' : `${n.toLocaleString('es-AR')} reproducciones`);
const minutos = (s: number) => `${Math.max(1, Math.round(s / 60))} min`;

/** Tarjeta de video: miniatura 16:9, título, competencia y duración; barra de progreso si se empezó a ver. */
const TarjetaVideo: React.FC<{
  video: VideoTv;
  progreso?: number;
  onVer: () => void;
  copia?: boolean;
  /** En la grilla de "Ver todo": ocupa el ancho de su celda en vez de un ancho fijo. */
  enGrilla?: boolean;
  /** "Seguí viendo": muestra una ✕ para sacarlo de la fila. */
  onQuitar?: () => void;
  /** "Seguí viendo": tarjeta ancha con los detalles del partido a la derecha de la miniatura. */
  detallada?: boolean;
}> = ({ video, progreso, onVer, copia, enGrilla, onQuitar, detallada }) =>
  detallada && !enGrilla ? (
    <TarjetaDetallada video={video} progreso={progreso} onVer={onVer} copia={copia} onQuitar={onQuitar} />
  ) : (
  <li className={`relative ${enGrilla ? 'min-w-0' : 'w-40 shrink-0 sm:w-64'}`} aria-hidden={copia || undefined}>
    {onQuitar && (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onQuitar();
        }}
        tabIndex={copia ? -1 : undefined}
        aria-label={`Sacar ${titulo(video)} de Seguí viendo`}
        title="Sacar de Seguí viendo"
        className="absolute right-1.5 top-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-sm text-white ring-1 ring-white/20 hover:bg-black"
      >
        ✕
      </button>
    )}
    <button
      type="button"
      onClick={onVer}
      tabIndex={copia ? -1 : undefined}
      className="group block w-full text-left focus:outline-none"
      aria-label={`Ver ${tituloConResultado(video)}`}
    >
      <span className="relative block overflow-hidden rounded-lg bg-slate-800 ring-1 ring-white/10 transition duration-200 group-hover:scale-[1.04] group-hover:ring-2 group-hover:ring-white/60 group-focus-visible:ring-2 group-focus-visible:ring-brand-400">
        <MiniaturaVideo video={video} />
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-2xs font-semibold tabular-nums text-white">
          {minutos(video.duracion)}
        </span>
        {progreso !== undefined && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <span className="block h-full bg-red-600" style={{ width: `${Math.min(100, Math.max(4, progreso * 100))}%` }} />
          </span>
        )}
      </span>
      <span className="mt-1.5 block truncate text-xs font-semibold text-white sm:mt-2 sm:text-sm">{titulo(video)}</span>
      <span className="block truncate text-2xs text-slate-400 sm:text-xs">{subtitulo(video)}</span>
    </button>
  </li>
);

/**
 * Tarjeta ancha de "Seguí viendo": miniatura a la izquierda y, a la derecha, los equipos con sus
 * escudos, competencia y fase, fecha, cuánto falta y "Continuar". El resultado va en la miniatura.
 */
const TarjetaDetallada: React.FC<{ video: VideoTv; progreso?: number; onVer: () => void; copia?: boolean; onQuitar?: () => void }> = ({
  video,
  progreso,
  onVer,
  copia,
  onQuitar,
}) => {
  const restanMin = progreso !== undefined ? Math.max(1, Math.round((video.duracion * (1 - Math.min(1, progreso))) / 60)) : null;
  const equipos = esPartido(video)
    ? [
        { e: video.equipoLocal, f: 'Local' },
        { e: video.equipoVisitante, f: 'Visitante' },
      ]
    : [];
  return (
    <li className="relative w-72 shrink-0 sm:w-[26rem]" aria-hidden={copia || undefined}>
      <button
        type="button"
        onClick={onVer}
        tabIndex={copia ? -1 : undefined}
        aria-label={`Seguir viendo ${tituloConResultado(video)}`}
        className="group flex w-full gap-3 rounded-xl bg-white/5 p-2 text-left ring-1 ring-white/10 transition hover:bg-white/10 hover:ring-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        <span className="relative w-28 shrink-0 self-start overflow-hidden rounded-lg bg-slate-800 sm:w-44">
          <MiniaturaVideo video={video} />
          <span className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition group-hover:opacity-100" aria-hidden="true">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-950">▶</span>
          </span>
          {progreso !== undefined && (
            <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
              <span className="block h-full bg-red-600" style={{ width: `${Math.min(100, Math.max(4, progreso * 100))}%` }} />
            </span>
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 pr-6">
          {equipos.length > 0 ? (
            equipos.map(({ e, f }) => (
              <span key={f} className="flex min-w-0 items-center gap-1.5">
                {e?.escudo ? (
                  <img src={e.escudo} alt="" className="h-4 w-4 shrink-0 rounded-full bg-white object-contain" loading="lazy" />
                ) : (
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-700 text-2xs font-bold" aria-hidden="true">
                    {(e?.nombre ?? f).charAt(0)}
                  </span>
                )}
                <span className="truncate text-xs font-semibold text-white sm:text-sm">{e?.nombre ?? f}</span>
              </span>
            ))
          ) : (
            <span className="line-clamp-2 text-xs font-semibold text-white sm:text-sm">{titulo(video)}</span>
          )}
          <span className="truncate text-2xs text-slate-400 sm:text-xs">
            {[nombreCompetencia(video), video.fase?.nombre].filter(Boolean).join(' · ')}
          </span>
          <span className="mt-auto flex items-center gap-2 text-2xs sm:text-xs">
            {restanMin !== null && <span className="font-semibold text-slate-200">Te quedan {restanMin} min</span>}
            {video.fecha && <span className="hidden text-slate-400 sm:inline">· {fechaCorta(video.fecha)}</span>}
          </span>
        </span>
      </button>
      {onQuitar && (
        <button
          type="button"
          onClick={onQuitar}
          tabIndex={copia ? -1 : undefined}
          aria-label={`Sacar ${titulo(video)} de Seguí viendo`}
          title="Sacar de Seguí viendo"
          className="absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full text-xs text-slate-300 hover:bg-white/15 hover:text-white"
        >
          ✕
        </button>
      )}
    </li>
  );
};

/** Fila horizontal deslizable, con flechas en escritorio. */
const MAX_EN_FILA = 20;
const FilaCatalogo: React.FC<{
  titulo: string;
  videos: VideoTv[];
  progreso?: (v: VideoTv) => number | undefined;
  onVer: (id: string) => void;
  onVerTodo?: () => void;
  onQuitar?: (id: string) => void;
}> = ({ titulo: tituloFila, videos: todos, progreso, onVer, onVerTodo, onQuitar }) => {
  const videos = todos.length > MAX_EN_FILA ? todos.slice(0, MAX_EN_FILA) : todos;
  const pista = useRef<HTMLUListElement>(null);
  // Arrastre con el mouse (click y deslizar). Con el dedo ya desliza el scroll nativo.
  const arrastre = useRef({ activo: false, x: 0, scroll: 0, movido: 0 });

  /**
   * Carrusel infinito: la lista se pinta tres veces y se arranca en la copia del medio. Cuando el
   * scroll se acerca a una punta, se salta exactamente una copia (sin animación): el contenido en
   * pantalla es idéntico, así que no se nota y se puede seguir en cualquier sentido sin fin.
   */
  const infinito = videos.length > 3;
  const lista = infinito ? [...videos, ...videos, ...videos] : videos;
  const anchoCopia = () => {
    const el = pista.current;
    if (!el || !infinito) return 0;
    const a = el.children[0] as HTMLElement | undefined;
    const b = el.children[videos.length] as HTMLElement | undefined;
    return a && b ? b.offsetLeft - a.offsetLeft : 0;
  };
  useEffect(() => {
    const el = pista.current;
    const ancho = anchoCopia();
    if (el && ancho) el.scrollLeft = ancho;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videos.length, infinito]);
  const alScrollear = () => {
    const el = pista.current;
    const ancho = anchoCopia();
    if (!el || !ancho) return;
    let salto = 0;
    if (el.scrollLeft < ancho * 0.5) salto = ancho;
    else if (el.scrollLeft > ancho * 1.5) salto = -ancho;
    if (!salto) return;
    el.scrollLeft += salto;
    arrastre.current.scroll += salto;
  };

  // Inercia del arrastre con mouse: al soltar sigue deslizando y frena de a poco (sin "ajustarse").
  const inercia = useRef({ vel: 0, ultimoX: 0, ultimoT: 0, raf: 0 });
  useEffect(() => () => cancelAnimationFrame(inercia.current.raf), []);

  if (videos.length === 0) return null;
  /**
   * Flechas: avanzan una cantidad entera de tarjetas (las que entran completas) con una animación
   * propia y pareja (ease-in-out, 520 ms). Se aplica como desplazamiento relativo cuadro a cuadro,
   * así el salto del carrusel infinito en el medio no la corta ni la hace saltar.
   */
  const mover = (dir: 1 | -1) => {
    const el = pista.current;
    const primera = el?.children[0] as HTMLElement | undefined;
    const segunda = el?.children[1] as HTMLElement | undefined;
    if (!el || !primera) return;
    const pasoTarjeta = segunda ? segunda.offsetLeft - primera.offsetLeft : primera.offsetWidth;
    const tarjetas = Math.max(1, Math.floor(el.clientWidth / pasoTarjeta));
    const total = dir * tarjetas * pasoTarjeta;
    cancelAnimationFrame(inercia.current.raf);
    const DURACION = 520;
    const inicio = performance.now();
    let hecho = 0;
    const suave = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / DURACION);
      // En píxeles enteros: algunos navegadores redondean scrollLeft y el error se acumularía.
      const objetivo = Math.round(total * suave(t));
      el.scrollLeft += objetivo - hecho;
      hecho = objetivo;
      if (t < 1) inercia.current.raf = requestAnimationFrame(paso);
    };
    inercia.current.raf = requestAnimationFrame(paso);
  };
  const alApretar = (e: React.PointerEvent<HTMLUListElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !pista.current) return;
    cancelAnimationFrame(inercia.current.raf);
    inercia.current = { vel: 0, ultimoX: e.clientX, ultimoT: performance.now(), raf: 0 };
    arrastre.current = { activo: true, x: e.clientX, scroll: pista.current.scrollLeft, movido: 0 };
  };
  const alMover = (e: React.PointerEvent<HTMLUListElement>) => {
    const a = arrastre.current;
    const el = pista.current;
    if (!a.activo || !el) return;
    const dx = e.clientX - a.x;
    a.movido = Math.max(a.movido, Math.abs(dx));
    // Velocidad del gesto (px/ms), suavizada.
    const ahora = performance.now();
    const i = inercia.current;
    const dt = Math.max(1, ahora - i.ultimoT);
    i.vel = i.vel * 0.7 + ((i.ultimoX - e.clientX) / dt) * 0.3;
    i.ultimoX = e.clientX;
    i.ultimoT = ahora;
    if (a.movido > 5) {
      if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
      el.scrollLeft = a.scroll - dx;
    }
  };
  const alSoltar = () => {
    const el = pista.current;
    const i = inercia.current;
    if (arrastre.current.activo && el && arrastre.current.movido > 5 && performance.now() - i.ultimoT < 100) {
      let vel = i.vel * 16; // px por cuadro
      const paso = () => {
        if (Math.abs(vel) < 0.3) return;
        el.scrollLeft += vel;
        vel *= 0.94; // rozamiento
        i.raf = requestAnimationFrame(paso);
      };
      i.raf = requestAnimationFrame(paso);
    }
    arrastre.current.activo = false;
    if (pista.current) pista.current.style.scrollSnapType = '';
  };
  return (
    <section className="group/fila relative min-w-0" aria-label={tituloFila}>
      <div className="mb-2 flex items-baseline gap-3">
        <h2 className="text-base font-bold text-white sm:text-lg">{tituloFila}</h2>
        {/* "Ver todo" (como "Explorar todos" de Netflix): siempre visible en celular, al pasar el mouse en escritorio. */}
        {onVerTodo && (
          <button
            type="button"
            onClick={onVerTodo}
            className="text-xs font-semibold text-sky-300 hover:text-sky-200 focus:opacity-100 lg:opacity-0 lg:transition lg:group-hover/fila:opacity-100"
          >
            Ver todo{todos.length > videos.length ? ` (${todos.length})` : ''} ›
          </button>
        )}
      </div>
      <ul
        ref={pista}
        onScroll={infinito ? alScrollear : undefined}
        onPointerDown={alApretar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onDragStart={(e) => e.preventDefault()}
        // Un arrastre no abre el video.
        onClickCapture={(e) => {
          if (arrastre.current.movido > 5) {
            e.preventDefault();
            e.stopPropagation();
            arrastre.current.movido = 0;
          }
        }}
        className="-mx-4 flex cursor-grab gap-2 overflow-x-auto sm:gap-3 px-4 pb-2 select-none active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {lista.map((v, i) => {
          // Sólo la copia del medio es "real" para el teclado y los lectores de pantalla.
          const copia = infinito && Math.floor(i / videos.length) !== 1;
          return (
            <TarjetaVideo
              key={`${v._id}-${i}`}
              video={v}
              progreso={progreso?.(v)}
              onVer={() => onVer(v._id)}
              copia={copia}
              onQuitar={onQuitar ? () => onQuitar(v._id) : undefined}
              detallada={Boolean(onQuitar)}
            />
          );
        })}
      </ul>
      {videos.length > 3 && (
        <>
          <button
            type="button"
            onClick={() => mover(-1)}
            aria-label={`Anteriores de ${tituloFila}`}
            className="absolute -left-2 top-[45%] hidden h-10 w-10 items-center justify-center rounded-full bg-black/70 text-xl text-white opacity-0 transition group-hover/fila:opacity-100 lg:flex"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => mover(1)}
            aria-label={`Siguientes de ${tituloFila}`}
            className="absolute -right-2 top-[45%] hidden h-10 w-10 items-center justify-center rounded-full bg-black/70 text-xl text-white opacity-0 transition group-hover/fila:opacity-100 lg:flex"
          >
            ›
          </button>
        </>
      )}
    </section>
  );
};

/** Celular en horizontal: el video pasa a ocupar toda la pantalla. */
const CONSULTA_APAISADO = '(orientation: landscape) and (max-height: 500px)';
const useApaisado = () => {
  const [apaisado, setApaisado] = useState(() => window.matchMedia?.(CONSULTA_APAISADO).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(CONSULTA_APAISADO);
    if (!mq) return;
    const alCambiar = () => setApaisado(mq.matches);
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);
  return apaisado;
};

const TvPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const canal = searchParams.get('canal') ?? '';
  const ver = searchParams.get('ver');

  const { data, isLoading, isLoadingError, error, refetch } = useQuery<CatalogoTv>({
    queryKey: ['tv', 'catalogo'],
    queryFn: async () => {
      const r = await fetchWithAuth<{ ahora: number; items: VideoTv[]; canales?: CanalTv[] }>('/tv/videos');
      return { items: r.items ?? [], canales: r.canales ?? [], desfase: (r.ahora ?? Date.now()) - Date.now() };
    },
    staleTime: 1000 * 60 * 5,
    // Volver a la pestaña no puede cambiar la programación en medio de un video.
    refetchOnWindowFocus: false,
  });
  const items = useMemo(() => data?.items ?? [], [data]);
  const canalesAdmin = useMemo(() => data?.canales ?? [], [data]);

  // --- En vivo (YouTube) ------------------------------------------------------------------
  // Se pide aparte y seguido: la programación grabada cambia poco, un vivo empieza y termina.
  const { data: vivoData, dataUpdatedAt: vivoActualizado } = useQuery<{
    canales: { slug: string; vivos: VivoTv[] }[];
    vivos: VivoTv[];
  }>({
    queryKey: ['tv', 'vivo'],
    queryFn: () => fetchWithAuth('/tv/vivo'),
    staleTime: 60_000,
    refetchInterval: 120_000,
    enabled: canalesAdmin.some((c) => c.conVivo),
  });
  // Lo persistido en localStorage puede ser de un vivo que ya terminó: si es viejo, no se usa.
  const vivosCanal = useMemo((): VivoTv[] => {
    if (!vivoData || Date.now() - vivoActualizado > 5 * 60_000) return [];
    return canal ? vivoData.canales.find((c) => c.slug === canal)?.vivos ?? [] : vivoData.vivos;
  }, [vivoData, vivoActualizado, canal]);
  const vivosAlAire = useCallback(
    (slug: string) =>
      vivoData && Date.now() - vivoActualizado <= 5 * 60_000 ? vivoData.canales.find((c) => c.slug === slug)?.vivos.length ?? 0 : 0,
    [vivoData, vivoActualizado],
  );
  const soloVivo = canalesAdmin.find((c) => c.slug === canal)?.soloVivo ?? false;
  const [verGrabado, setVerGrabado] = useState(false);
  const [senal, setSenal] = useState<string | null>(null);
  useEffect(() => setVerGrabado(false), [canal]);
  const enVivoVisible = vivosCanal.length > 0 && !verGrabado && !ver;
  const desfase = data?.desfase ?? 0;
  const reloj = useCallback(() => Date.now() + desfase, [desfase]);

  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setAhora(reloj()), 1000);
    return () => window.clearInterval(t);
  }, [reloj]);

  // [valor del <select>, nombre, cantidad]. Con canales de Admin el valor es el slug.
  const canales = useMemo((): [string, string, number][] => {
    if (canalesAdmin.length) return canalesAdmin.map((c) => [c.slug, c.nombre, c.soloVivo ? vivosAlAire(c.slug) : c.ids.length]);
    const conteo = new Map<string, number>();
    items.forEach((v) => conteo.set(nombreCompetencia(v), (conteo.get(nombreCompetencia(v)) ?? 0) + 1));
    return Array.from(conteo.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([nombre, n]): [string, string, number] => [nombre, nombre, n]);
  }, [items, canalesAdmin, vivosAlAire]);

  const { actual, emisiones } = useMemo(() => grilla(items, canal, ahora, 4, 10, canalesAdmin), [items, canal, ahora, canalesAdmin]);
  // Un chat por canal. "Todo" (y los canales armados por competencia, sin _id) usan el general.
  const canalDelChat = canalesAdmin.find((c) => c.slug === canal && !c.soloVivo);
  const vod = ver ? items.find((v) => v._id === ver) ?? null : null;
  const modo: 'vivo' | 'vod' = vod ? 'vod' : 'vivo';
  const enPantalla: VideoTv | null = vod ?? actual?.video ?? null;
  const proxima = actual ? emisiones.find((e) => e.desde === actual.hasta) : undefined;

  // --- Player -----------------------------------------------------------------------------
  const contenedor = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const cargado = useRef<string | null>(null);
  /** On demand: qué parte del partido está sonando. */
  const parteVod = useRef(0);
  const [listo, setListo] = useState(false);
  const [errorApi, setErrorApi] = useState(false);
  const [silenciado, setSilenciado] = useState(true);
  const [repitiendo, setRepitiendo] = useState(false);
  const [mostrarResultado, setMostrarResultado] = useState(false);
  /** Clave (`cargado`) del video que YouTube no pudo reproducir: privado, borrado o sin embed. */
  const [fallido, setFallido] = useState<string | null>(null);

  const segundoEsperado = useCallback((e: Emision) => e.video.inicio + (reloj() - e.desde) / 1000, [reloj]);

  // Lo que necesitan los callbacks del player, siempre en su versión vigente.
  const vivoRef = useRef({ actual, modo, vod, segundoEsperado });
  vivoRef.current = { actual, modo, vod, segundoEsperado };

  const volverAlVivo = useCallback(() => {
    const next = new URLSearchParams(searchParams);
    next.delete('ver');
    setSearchParams(next);
  }, [searchParams, setSearchParams]);
  /** Desde lo grabado (grilla u on demand) a la transmisión de YouTube que está al aire. */
  const volverATransmision = useCallback(() => {
    setVerGrabado(false);
    if (searchParams.has('ver')) volverAlVivo();
  }, [searchParams, volverAlVivo]);
  const volverAlVivoRef = useRef(volverAlVivo);
  volverAlVivoRef.current = volverAlVivo;

  const hayContenido = enPantalla !== null;

  // El player se recrea al cambiar de modo: en vivo no lleva controles, on demand sí, y
  // YouTube no deja cambiar eso sobre un player ya creado.
  useEffect(() => {
    if (enVivoVisible || !hayContenido || !contenedor.current) return;
    let cancelado = false;
    const destino = document.createElement('div');
    contenedor.current.appendChild(destino);

    const { actual: a, vod: v, segundoEsperado: esperado } = vivoRef.current;
    const video = v ?? a?.video;
    if (!video) return;
    const guardado = v ? leerVod(v._id) : null;
    parteVod.current = guardado && v?.partes?.[guardado.parte] ? guardado.parte : 0;
    const enParte = v ? parteDe(v, parteVod.current) : null;
    const inicio = v
      ? guardado?.segundo || enParte!.inicio
      : a
        ? esperado(a)
        : 0;
    cargado.current = v ? `vod-${v._id}` : a ? `${a.desde}-${a.video._id}` : null;

    cargarYoutubeIframeApi()
      .then((YT) => {
        if (cancelado) return;
        player.current = new YT.Player(destino, {
          host: 'https://www.youtube-nocookie.com',
          videoId: enParte?.videoId ?? video.videoId,
          playerVars: {
            autoplay: 1,
            mute: 1, // autoplay con sonido lo bloquean los navegadores; se activa con un clic
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            start: Math.floor(inicio),
            controls: modo === 'vod' ? 1 : 0,
            disablekb: modo === 'vod' ? 0 : 1,
          },
          events: {
            onReady: (e) => {
              setListo(true);
              if (sessionStorage.getItem('tv-sonido') === '1') {
                e.target.unMute();
                // Si el navegador no lo permitió, sigue silenciado: reflejarlo.
                window.setTimeout(() => setSilenciado(e.target.isMuted()), 800);
              }
            },
            onStateChange: (e) => {
              if (e.data === YT.PlayerState.ENDED && vivoRef.current.modo === 'vod') {
                const actualVod = vivoRef.current.vod;
                // Grabación en partes: terminó una, sigue la próxima.
                if (actualVod?.partes && parteVod.current < actualVod.partes.length - 1) {
                  parteVod.current += 1;
                  const p = actualVod.partes[parteVod.current];
                  e.target.loadVideoById({ videoId: p.videoId, startSeconds: p.inicio });
                  return;
                }
                const id = actualVod?._id;
                if (id) sessionStorage.removeItem(claveVod(id));
                volverAlVivoRef.current();
              }
            },
            onError: (e) => {
              console.warn('[Overtime TV] error del reproductor', e.data, cargado.current);
              setFallido(cargado.current);
            },
          },
        });
      })
      .catch(() => !cancelado && setErrorApi(true));

    return () => {
      cancelado = true;
      player.current?.destroy();
      player.current = null;
      setListo(false);
      setRepitiendo(false);
      destino.remove();
    };
    // Se recrea sólo al cambiar de modo o de partido on demand; en vivo, los cambios de
    // emisión se cargan sobre el mismo player (efecto de abajo).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo, vod?._id, hayContenido, enVivoVisible]);

  // En vivo: al cambiar la emisión, cargar el siguiente partido en el segundo que corresponde.
  useEffect(() => {
    if (modo !== 'vivo' || !listo || !player.current || !actual) return;
    const clave = `${actual.desde}-${actual.video._id}`;
    if (cargado.current === clave) return;
    cargado.current = clave;
    setRepitiendo(false);
    player.current.setPlaybackRate(1);
    player.current.loadVideoById({ videoId: actual.video.videoId, startSeconds: segundoEsperado(actual) });
  }, [modo, listo, actual, segundoEsperado]);

  // En vivo: corregir el desfase (buffering, pestaña en segundo plano) y no dejar que quede pausado.
  useEffect(() => {
    if (modo !== 'vivo' || !listo || repitiendo) return;
    const t = window.setInterval(() => {
      const p = player.current;
      const a = vivoRef.current.actual;
      if (!p || !a || !window.YT) return;
      const esperado = vivoRef.current.segundoEsperado(a);
      if (Math.abs(p.getCurrentTime() - esperado) > TOLERANCIA_DESFASE_S) p.seekTo(esperado, true);
      if (p.getPlayerState() === window.YT.PlayerState.PAUSED) p.playVideo();
    }, 3000);
    return () => window.clearInterval(t);
  }, [modo, listo, repitiendo]);

  // On demand: recordar por dónde iba, para retomar al volver de la ficha del partido.
  useEffect(() => {
    if (modo !== 'vod' || !listo || !vod) return;
    const t = window.setInterval(() => {
      const s = player.current?.getCurrentTime();
      if (s) sessionStorage.setItem(claveVod(vod._id), `${parteVod.current}:${Math.floor(s)}`);
    }, 5000);
    return () => window.clearInterval(t);
  }, [modo, listo, vod]);

  const repetir = () => {
    const p = player.current;
    if (!p || repitiendo || !enPantalla) return;
    const desde = Math.max(enPantalla.inicio, p.getCurrentTime() - SEGUNDOS_REPETICION);
    p.seekTo(desde, true);
    p.setPlaybackRate(VELOCIDAD_REPETICION);
    setRepitiendo(true);
  };

  // Termina la repetición: velocidad normal y, en vivo, de vuelta al segundo de la emisión.
  useEffect(() => {
    if (!repitiendo) return;
    const t = window.setTimeout(() => {
      const p = player.current;
      setRepitiendo(false);
      if (!p) return;
      p.setPlaybackRate(1);
      const a = vivoRef.current.actual;
      if (vivoRef.current.modo === 'vivo' && a) p.seekTo(vivoRef.current.segundoEsperado(a), true);
    }, (SEGUNDOS_REPETICION / VELOCIDAD_REPETICION) * 1000);
    return () => window.clearTimeout(t);
  }, [repitiendo]);

  const alternarSonido = () => {
    const p = player.current;
    if (!p) return;
    if (p.isMuted()) {
      p.unMute();
      p.playVideo();
      sessionStorage.setItem('tv-sonido', '1');
      setSilenciado(false);
    } else {
      p.mute();
      sessionStorage.removeItem('tv-sonido');
      setSilenciado(true);
    }
  };

  /**
   * Achicar/agrandar (estilo Spotify): `encendida = false` = mini reproductor flotante abajo a la
   * derecha. Es el mismo player (no se recrea), así que sigue sonando y en el segundo que va.
   * Elegir un partido lo vuelve a agrandar. Se recuerda entre visitas.
   */
  const [encendida, setEncendida] = useState(() => {
    try {
      return localStorage.getItem('tv-encendida') !== '0';
    } catch {
      return true;
    }
  });
  /**
   * Cerrar el mini reproductor: desaparece y queda en silencio (el player sigue montado, así al
   * volver la emisión está en el segundo que corresponde). Se reabre con el botón del encabezado o
   * eligiendo un partido.
   */
  const [cerrado, setCerrado] = useState(false);
  const cerrarMini = () => {
    player.current?.mute();
    setSilenciado(true);
    setCerrado(true);
  };
  const alternarEncendido = (forzar?: boolean) => {
    const nueva = forzar ?? !encendida;
    setCerrado(false);
    if (nueva === encendida) return;
    // Achicado = mini reproductor: sigue sonando (como Spotify), no se silencia.
    setEncendida(nueva);
    try {
      localStorage.setItem('tv-encendida', nueva ? '1' : '0');
    } catch {
      /* sin almacenamiento: no se recuerda */
    }
  };

  // --- Gente mirando, reproducciones y me gusta ----------------------------------------------
  const claveSonando = vod ? `vod-${vod._id}` : actual ? `${actual.desde}-${actual.video._id}` : null;
  // Mini reproductor cerrado o video caído: la página está abierta, pero no se está mirando.
  const mirandoVideo = !enVivoVisible && !soloVivo && !cerrado && enPantalla !== null && fallido !== claveSonando;
  /** Sala de un canal: la de su chat. "Todo" es `tv`; un canal armado por competencia no tiene. */
  const salaDeCanal = useCallback(
    (valor: string) => {
      if (!valor) return 'tv';
      const c = canalesAdmin.find((x) => x.slug === valor);
      return c ? `canal:${c._id}` : null;
    },
    [canalesAdmin],
  );
  const transmision = enVivoVisible ? vivosCanal.find((v) => v.videoId === senal) ?? vivosCanal[0] : null;
  const salaCanal = salaDeCanal(canal);
  // On demand no se está mirando el canal.
  const salasMiradas = [
    (transmision || (mirandoVideo && modo === 'vivo')) && salaCanal,
    transmision && `vivo:${transmision.videoId}`,
  ].filter((s): s is string => Boolean(s));
  const mirando = usePresenciaTv(salasMiradas);
  const mirandoCanal = (valor: string) => {
    const sala = salaDeCanal(valor);
    return sala ? mirando[sala] ?? 0 : 0;
  };
  const { numeros, meGustan, alternarMeGusta } = useInteraccionTv();
  // Suma igual on demand que en la programación: la idea de la TV es dejarla prendida.
  useContarReproduccion(player, listo && mirandoVideo ? enPantalla?._id ?? null : null);

  // Volumen 0–100 (además del silencio). Subir desde 0 o silenciado activa el sonido.
  const [volumen, setVolumen] = useState(() => {
    const v = Number(sessionStorage.getItem('tv-volumen'));
    return Number.isFinite(v) && v > 0 ? v : 100;
  });
  const [volumenAbierto, setVolumenAbierto] = useState(false);
  // Modal de información del partido en pantalla (equipos, resultado, competencia, ficha).
  const [infoAbierta, setInfoAbierta] = useState(false);
  useEffect(() => {
    if (!infoAbierta) return;
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && setInfoAbierta(false);
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [infoAbierta]);
  const cambiarVolumen = (v: number) => {
    const p = player.current;
    setVolumen(v);
    sessionStorage.setItem('tv-volumen', String(v));
    if (!p) return;
    p.setVolume?.(v);
    if (v === 0) {
      p.mute();
      setSilenciado(true);
    } else if (p.isMuted()) {
      p.unMute();
      p.playVideo();
      sessionStorage.setItem('tv-sonido', '1');
      setSilenciado(false);
    }
  };
  // Al crearse el player, aplicar el volumen elegido.
  useEffect(() => {
    if (listo) player.current?.setVolume?.(volumen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo]);

  // --- Compartir ---------------------------------------------------------------------------
  // El link abre ese partido on demand; la vista previa (OG) la arma api/seo.js para los bots.
  const [copiado, setCopiado] = useState(false);
  const compartir = async () => {
    if (!enPantalla) return;
    const url = `${window.location.origin}/tv?ver=${enPantalla._id}`;
    const title = `${titulo(enPantalla)} en Overtime TV`;
    try {
      if (navigator.share) {
        await navigator.share({ title, text: `Mirá ${titulo(enPantalla)} en Overtime TV`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') console.warn('[Overtime TV] no se pudo compartir', err);
    }
  };

  // --- Expandir / horizontal ------------------------------------------------------------------
  // Pantalla completa nativa donde se puede (Android, desktop); en iPhone Safari no deja poner
  // en fullscreen un div, así que el mismo estado lo resuelve por CSS (fixed inset-0).
  const pantalla = useRef<HTMLDivElement>(null);
  const [expandido, setExpandido] = useState(false);
  const apaisado = useApaisado();
  const inmersivo = expandido || apaisado;

  const pantallaCompleta = () => {
    if (expandido) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      setExpandido(false);
      return;
    }
    setExpandido(true);
    pantalla.current
      ?.requestFullscreen?.()
      .then(() => {
        const o = window.screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        return o?.lock?.('landscape');
      })
      .catch(() => undefined);
  };

  /**
   * Celular en vertical: el navegador no deja abrir una página ya girada (girar la pantalla exige
   * un gesto del usuario y pantalla completa). Así que el PRIMER toque sobre el video, además de
   * activar el sonido, lo pasa a pantalla completa y lo traba en horizontal (Android/Chrome).
   * Al salir, se vuelve a la página en vertical con el resto del contenido para bajar.
   * En iPhone (Safari no permite trabar la orientación) basta con girar el teléfono: el modo
   * apaisado ya pone el video a pantalla completa.
   */
  const esCelularVertical = () =>
    window.matchMedia?.('(pointer: coarse) and (orientation: portrait) and (max-width: 767px)').matches ?? false;
  const tocarVideo = () => {
    alternarSonido();
    if (esCelularVertical() && !expandido) pantallaCompleta();
  };

  useEffect(() => {
    const alSalir = () => !document.fullscreenElement && setExpandido(false);
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && setExpandido(false);
    document.addEventListener('fullscreenchange', alSalir);
    window.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('fullscreenchange', alSalir);
      window.removeEventListener('keydown', alTeclear);
    };
  }, []);

  // Sin scroll de fondo mientras el video ocupa toda la pantalla.
  useEffect(() => {
    if (!inmersivo) return;
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previo;
    };
  }, [inmersivo]);

  const cambiarCanal = (nuevo: string) => {
    const next = new URLSearchParams(searchParams);
    if (nuevo) next.set('canal', nuevo);
    else next.delete('canal');
    next.delete('ver');
    setSearchParams(next, { replace: true });
  };

  const verOnDemand = (id: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('ver', id);
    setSearchParams(next);
  };

  // Guía como modal sobre la página (panel lateral en escritorio, hoja desde abajo en celular):
  // el reproductor siempre ocupa todo el ancho. Escape o tocar afuera la cierra.
  const [guiaAbierta, setGuiaAbierta] = useState(false);
  const botonGuiaRef = useRef<HTMLButtonElement>(null);
  const panelGuiaRef = useRef<HTMLDivElement>(null);
  const cerrarGuia = useCallback(() => {
    setGuiaAbierta(false);
    botonGuiaRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!guiaAbierta) return;
    panelGuiaRef.current?.querySelector<HTMLElement>('button')?.focus();
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrarGuia();
    };
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', alTeclear);
    return () => {
      window.removeEventListener('keydown', alTeclear);
      document.body.style.overflow = previo;
    };
  }, [guiaAbierta, cerrarGuia]);
  // Canales desplegados en la guía: arranca abierto el que se está viendo.
  const [expandidos, setExpandidos] = useState<Set<string>>(() => new Set([canal]));
  useEffect(() => {
    if (guiaAbierta) setExpandidos((s) => (s.has(canal) ? s : new Set(s).add(canal)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guiaAbierta]);
  const alternarCanal = (valor: string) =>
    setExpandidos((s) => {
      const n = new Set(s);
      if (n.has(valor)) n.delete(valor);
      else n.add(valor);
      return n;
    });
  /** Ir a un canal (en vivo) o a un partido on demand dentro de ese canal, y cerrar la guía. */
  const irA = (valor: string, videoId?: string) => {
    const next = new URLSearchParams(searchParams);
    if (valor) next.set('canal', valor);
    else next.delete('canal');
    if (videoId) next.set('ver', videoId);
    else next.delete('ver');
    setSearchParams(next);
    alternarEncendido(true); // elegir algo en la guía prende la pantalla
    cerrarGuia();
  };

  // Qué pasa ahora (y qué sigue) en cada canal, para elegir sin tener que cambiar.
  const alAirePorCanal = useMemo(
    () =>
      ([['', 'Todo', items.length], ...canales] as [string, string, number][]).map(([valor, nombre]) => {
        const g = grilla(items, valor, ahora, 4, 10, canalesAdmin);
        const sigue = g.actual ? g.emisiones.find((e) => e.desde === g.actual!.hasta) : undefined;
        const meta = canalesAdmin.find((c) => c.slug === valor);
        const vivos = valor ? vivoData?.canales.find((c) => c.slug === valor)?.vivos ?? [] : [];
        return { valor, nombre, actual: g.actual, emisiones: g.emisiones, sigue, soloVivo: meta?.soloVivo ?? false, vivos: vivosAlAire(valor) > 0 ? vivos : [] };
      }),
    [items, canales, canalesAdmin, ahora, vivoData, vivosAlAire],
  );
  const catalogoCanal = useMemo(
    () =>
      videosDelCanal(items, canal, canalesAdmin)
        .slice()
        .sort((a, b) => String(b.fecha ?? '').localeCompare(String(a.fecha ?? ''))),
    [items, canal, canalesAdmin],
  );

  // Fondo oscuro de borde a borde mientras se está en la TV (como las plataformas de streaming).
  useEffect(() => {
    const anterior = document.body.style.backgroundColor;
    const anteriorX = document.body.style.overflowX;
    document.body.style.backgroundColor = '#0b0f19';
    // El fondo de imagen usa w-screen (incluye la barra de scroll): sin esto aparecería scroll horizontal.
    document.body.style.overflowX = 'clip';
    return () => {
      document.body.style.backgroundColor = anterior;
      document.body.style.overflowX = anteriorX;
    };
  }, []);

  // Filas del catálogo (estilo Netflix): seguí viendo, recientes, finales y una por canal.
  // `versionVod` fuerza a recalcular "Seguí viendo" cuando se saca un video de la fila.
  const [versionVod, setVersionVod] = useState(0);
  const progresoVod = useCallback(
    (v: VideoTv) => {
      void versionVod;
      const { segundo } = leerVod(v._id);
      if (!segundo) return undefined;
      return (segundo - v.inicio) / Math.max(1, v.duracion);
    },
    [versionVod],
  );
  const quitarDeSeguir = (id: string) => {
    try {
      sessionStorage.removeItem(claveVod(id));
    } catch {
      /* sin almacenamiento */
    }
    setVersionVod((n) => n + 1);
  };
  // "Ver todo": grilla completa de una fila, en un panel sobre la página.
  const [filaCompleta, setFilaCompleta] = useState<{ titulo: string; videos: VideoTv[]; conProgreso?: boolean } | null>(null);
  useEffect(() => {
    if (!filaCompleta) return;
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && setFilaCompleta(null);
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', alTeclear);
    return () => {
      window.removeEventListener('keydown', alTeclear);
      document.body.style.overflow = previo;
    };
  }, [filaCompleta]);
  const filasCatalogo = useMemo(() => {
    const filas: { titulo: string; videos: VideoTv[]; conProgreso?: boolean }[] = [];
    const seguir = items.filter((v) => progresoVod(v) !== undefined);
    filas.push({ titulo: 'Seguí viendo', videos: seguir, conProgreso: true });
    const porId = new Map(items.map((v) => [v._id, v]));
    filas.push({ titulo: 'Videos que te gustaron', videos: meGustan.map((id) => porId.get(id)).filter((v): v is VideoTv => Boolean(v)) });
    const destacados = canalesAdmin.find((c) => c.slug === canal)?.destacados ?? [];
    filas.push({ titulo: 'Destacados del canal', videos: destacados.map((id) => porId.get(id)).filter((v): v is VideoTv => Boolean(v)) });
    filas.push({ titulo: canal ? 'Lo último del canal' : 'Agregados recientemente', videos: catalogoCanal });
    filas.push({
      titulo: 'Finales',
      videos: catalogoCanal.filter((v) => /final/i.test(v.fase?.nombre ?? '') && !/semi|cuarto|octavo/i.test(v.fase?.nombre ?? '')),
    });
    if (!canal) {
      for (const [valor, nombre] of canales) {
        if (canalesAdmin.find((c) => c.slug === valor)?.soloVivo) continue;
        filas.push({ titulo: nombre, videos: videosDelCanal(items, valor, canalesAdmin) });
      }
    }
    return filas;
  }, [items, canal, canales, canalesAdmin, catalogoCanal, progresoVod, meGustan]);

  const verDesdeFila = (id: string) => {
    alternarEncendido(true); // elegir un partido prende la pantalla
    verOnDemand(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // --- Render -----------------------------------------------------------------------------
  // Canales como chips: sólo en las pantallas sin guía (transmisión en vivo / canal sólo-vivo),
  // para poder cambiar de canal desde ahí. En la vista normal los canales están en la guía.
  const chipsCanales = (
    <div role="group" aria-label="Canales" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {([['', 'Todo', items.length], ...canales] as [string, string, number][]).map(([valor, nombre, n]) => {
        const activo = canal === valor;
        const enVivo = valor ? vivosAlAire(valor) > 0 : false;
        return (
          <button
            key={valor || 'todo'}
            type="button"
            onClick={() => cambiarCanal(valor)}
            aria-pressed={activo}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
              activo ? 'bg-white text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            {enVivo && <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" aria-label="en vivo" />}
            {nombre}
            <span className={`text-xs tabular-nums ${activo ? 'text-slate-600' : 'text-slate-400'}`}>{n}</span>
            {mirandoCanal(valor) > 0 && (
              <span className={`text-xs tabular-nums ${activo ? 'text-slate-600' : 'text-slate-300'}`}>· {mirandoTexto(mirandoCanal(valor))}</span>
            )}
          </button>
        );
      })}
    </div>
  );

  const encabezado = (
    <header className="flex min-w-0 items-center justify-between gap-3">
      <h1 className="flex items-center gap-2 text-xl font-black tracking-tight text-white sm:text-2xl">
        <TvIcon className="h-6 w-6 text-red-500 sm:h-7 sm:w-7" aria-hidden="true" /> Overtime TV
      </h1>
      <div className="flex items-center gap-2">
      {!enVivoVisible && !soloVivo && (
        <button
          type="button"
          onClick={() => alternarEncendido()}
          aria-pressed={!encendida}
          aria-label={encendida ? 'Achicar el reproductor' : 'Agrandar el reproductor'}
          title={encendida ? 'Achicar (sigue en un mini reproductor)' : 'Agrandar'}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
            encendida ? 'bg-white/10 text-slate-100 hover:bg-white/20' : 'bg-white text-slate-950 hover:bg-slate-200'
          }`}
        >
          {/* Ícono "imagen en imagen": un recuadro chico dentro de la pantalla. */}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
            <rect x="2.5" y="4.5" width="19" height="15" rx="2" />
            <rect x="12" y="12" width="7" height="5" rx="1" fill="currentColor" stroke="none" />
          </svg>
        </button>
      )}
      {/* En la pantalla de vivo no hay guía: ahí se cambia de canal con los chips. */}
      {!enVivoVisible && !soloVivo && (
      <button
        ref={botonGuiaRef}
        type="button"
        onClick={() => setGuiaAbierta(true)}
        aria-haspopup="dialog"
        aria-expanded={guiaAbierta}
        className="flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-sm font-semibold text-slate-100 hover:bg-white/20"
      >
        <span aria-hidden="true">☰</span> Guía
      </button>
      )}
      </div>
    </header>
  );

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-slate-300">
        <TvIcon className="mr-2 h-6 w-6 animate-pulse" aria-hidden="true" /> Sintonizando Overtime TV…
      </div>
    );
  }

  if (isLoadingError || errorApi) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <p className="mb-4 text-slate-200">No pudimos encender Overtime TV.</p>
        {codigoSoporteDe(error) && <p className="mb-4 text-xs text-slate-400">Código de soporte:{codigoSoporteDe(error)}</p>}
        <button
          type="button"
          onClick={() => (errorApi ? window.location.reload() : refetch())}
          className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (enVivoVisible) {
    return (
      <div className="min-w-0 space-y-3 sm:space-y-4">
        {encabezado}
        {chipsCanales}
        <EnVivo
          vivos={vivosCanal}
          senal={senal}
          onSenal={setSenal}
          mirando={mirando}
          onVerGrabado={items.length > 0 && !soloVivo ? () => setVerGrabado(true) : undefined}
        />
      </div>
    );
  }

  if (soloVivo) {
    return (
      <div className="min-w-0 space-y-3 sm:space-y-4">
        {encabezado}
        {chipsCanales}
        <div className="mx-auto max-w-md py-16 text-center text-slate-200">
          <p className="mb-4">Ahora no hay nada transmitiéndose en vivo. Cuando empiece una transmisión, aparece acá sola.</p>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => cambiarCanal('')}
              className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700"
            >
              Ver los partidos grabados
            </button>
          )}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md py-16 text-center text-slate-200">
        Todavía no hay partidos con video. Cuando se carguen links de YouTube a los partidos, van a aparecer acá.
      </div>
    );
  }

  const restante = actual ? actual.hasta - ahora : Infinity;
  const noDisponible = fallido !== null && fallido === claveSonando;
  const numerosEnPantalla = (enPantalla && numeros[enPantalla._id]) || { vistas: 0, meGusta: 0 };
  const genteEnCanal = modo === 'vivo' ? mirandoCanal(canal) : 0;

  // Fondo estilo Netflix: la imagen de lo que está en pantalla, enorme, desenfocada y oscurecida,
  // de borde a borde detrás de la parte de arriba, fundiéndose con el fondo hacia abajo y los costados.
  const fondoId = enPantalla ? enPantalla.partes?.[parteVod.current]?.videoId ?? enPantalla.videoId : null;

  return (
    <div className="relative isolate min-w-0 space-y-3 sm:space-y-4">
      {fondoId && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-0 -z-10 -mt-6 h-[75vh] w-screen -translate-x-1/2 overflow-hidden"
        >
          <img
            key={fondoId}
            src={`https://i.ytimg.com/vi/${fondoId}/hqdefault.jpg`}
            alt=""
            className="h-full w-full scale-110 object-cover opacity-45 blur-2xl transition-opacity duration-1000"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0b0f19]/30 via-[#0b0f19]/60 to-[#0b0f19]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,#0b0f19_100%)]" />
        </div>
      )}
      {encabezado}

      {vivosCanal.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-2">
          <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-red-100">
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-600" aria-hidden="true" />
            <span className="truncate">
              {vivosCanal.length > 1 ? `${vivosCanal.length} transmisiones en vivo ahora` : `En vivo ahora: ${vivosCanal[0].titulo}`}
            </span>
          </p>
          <button
            type="button"
            onClick={volverATransmision}
            className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700"
          >
            Ver el vivo
          </button>
        </div>
      )}

      <div className={`grid min-w-0 gap-3 sm:gap-4 ${encendida ? 'lg:grid-cols-[minmax(0,1fr)_20rem]' : ''}`}>
        <div
          ref={pantalla}
          // Sólo se oculta la pantalla (no el contenedor): la guía, que es un modal, vive al lado.
          className={`min-w-0 overflow-hidden bg-black text-white ${
            inmersivo ? 'fixed inset-0 z-50 flex flex-col' : 'relative rounded-xl'
          } ${
            // Mini reproductor (Spotify): el MISMO reproductor, chico y flotando abajo a la derecha,
            // por encima de la barra inferior del celular. Sigue sonando mientras se navega.
            !encendida && !inmersivo
              ? cerrado
                ? 'hidden'
                : '!fixed bottom-[calc(var(--alto-barra-inferior,0px)+0.75rem)] right-3 z-40 w-56 shadow-2xl ring-1 ring-white/20 sm:w-80'
              : ''
          }`}
        >
          <div
            className={`relative w-full [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:h-full [&_iframe]:w-full ${
              inmersivo ? 'min-h-0 flex-1' : 'aspect-video'
            }`}
          >
            <div ref={contenedor} className="absolute inset-0" />

            {/* Capa del mini reproductor: título, tiempo, sonido y agrandar. Tocar el video lo agranda. */}
            {!encendida && !inmersivo && enPantalla && (
              <div className="absolute inset-0 z-30 flex flex-col justify-between bg-gradient-to-t from-black/90 via-black/20 to-black/40">
                <button
                  type="button"
                  onClick={() => alternarEncendido(true)}
                  className="absolute inset-0"
                  aria-label="Agrandar el reproductor"
                />
                <div className="relative flex justify-end gap-1 p-1">
                  <button
                    type="button"
                    onClick={alternarSonido}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 hover:bg-black/80"
                    aria-label={silenciado ? 'Activar sonido' : 'Silenciar'}
                  >
                    {silenciado ? <SpeakerXMarkIcon className="h-4 w-4" aria-hidden="true" /> : <SpeakerWaveIcon className="h-4 w-4" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => alternarEncendido(true)}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 hover:bg-black/80"
                    aria-label="Agrandar el reproductor"
                  >
                    <ArrowsPointingOutIcon className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={cerrarMini}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-sm hover:bg-black/80"
                    aria-label="Cerrar el reproductor"
                  >
                    ✕
                  </button>
                </div>
                <div className="pointer-events-none relative px-2 pb-1.5">
                  <p className="truncate text-xs font-bold">{titulo(enPantalla)}</p>
                  <p className="truncate text-2xs text-slate-300">
                    {modo === 'vivo' && actual
                      ? `En la TV · termina ${hora(actual.hasta)}`
                      : `On demand · ${minutos(enPantalla.duracion)}`}
                  </p>
                  {modo === 'vivo' && actual && (
                    <span className="mt-1 block h-1 overflow-hidden rounded bg-white/20">
                      <span
                        className="block h-full bg-red-600"
                        style={{ width: `${Math.min(100, ((ahora - actual.desde) / (actual.hasta - actual.desde)) * 100)}%` }}
                      />
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* En vivo, una capa transparente evita pausar o adelantar clickeando el video;
                mientras está silenciado, tocarla activa el sonido. */}
            {modo === 'vivo' &&
              (silenciado && listo ? (
                <button
                  type="button"
                  onClick={tocarVideo}
                  className="absolute inset-0 z-[5] cursor-pointer"
                  aria-label="Activar sonido"
                />
              ) : (
                <div className="absolute inset-0 z-[5]" aria-hidden="true" />
              ))}

            {/* Sin carteles fijos sobre el video (modo, sonido): esa info vive en la barra de abajo. */}
            {repitiendo && (
              <span className="absolute left-1/2 top-10 z-10 -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/80 px-2 py-0.5 text-xs font-bold uppercase tracking-wider sm:top-3">
                Cámara lenta
              </span>
            )}


            {modo === 'vivo' && proxima && restante < AVISO_PROXIMO_MS && !noDisponible && (
              <div className="absolute bottom-2 right-2 z-10 max-w-[45%] rounded-lg bg-slate-950/90 px-3 py-2 text-right text-sm shadow-lg sm:bottom-3 sm:right-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-300">A continuación</p>
                <p className="truncate font-semibold">{titulo(proxima.video)}</p>
              </div>
            )}

            {noDisponible && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950 p-4 text-center">
                <p className="font-semibold">Este video no está disponible.</p>
                {modo === 'vivo' ? (
                  <p className="text-sm text-slate-300">
                    {proxima ? `A las ${hora(proxima.desde)}: ${titulo(proxima.video)}` : 'Sigue en un momento.'}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={volverAlVivo}
                    className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold hover:bg-brand-700"
                  >
                    Volver a la TV
                  </button>
                )}
              </div>
            )}
          </div>

          {enPantalla && (encendida || inmersivo) && (
            <div
              className={`flex min-w-0 bg-slate-900 ${
                inmersivo ? 'items-center gap-2 px-2 py-1' : 'flex-col gap-2 px-3 py-3 sm:px-4'
              }`}
            >
              {/* Una sola línea: título (abre el modal con equipos, info y resultado) + controles. */}
              <div className="flex min-w-0 flex-1 items-center gap-1">
              <button
                type="button"
                onClick={() => setInfoAbierta(true)}
                aria-haspopup="dialog"
                className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1 text-left hover:bg-white/5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{titulo(enPantalla)}</span>
                  {!inmersivo && <span className="block truncate text-xs text-slate-400">
                    {[subtitulo(enPantalla), numerosEnPantalla.vistas > 0 && reproduccionesTexto(numerosEnPantalla.vistas)].filter(Boolean).join(' · ')}
                  </span>}
                </span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 text-xs font-bold text-slate-200" aria-hidden="true">
                  i
                </span>
                <span className="sr-only">Ver información del partido</span>
              </button>
              <BotonMeGusta
                key={enPantalla._id}
                gusta={meGustan.includes(enPantalla._id)}
                cantidad={numerosEnPantalla.meGusta}
                onCambiar={(gusta) => alternarMeGusta(enPantalla._id, gusta)}
              />
              </div>
              <div
                className={`flex shrink-0 items-center gap-1 ${
                  inmersivo ? '' : 'justify-between border-t border-white/10 pt-2'
                }`}
              >
                {genteEnCanal > 0 && (
                  <span className="flex items-center gap-1.5 whitespace-nowrap px-2 text-xs font-semibold tabular-nums text-slate-300">
                    <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" /> {mirandoTexto(genteEnCanal)}
                  </span>
                )}
                {/* On demand: volver a la emisión de la TV (antes era un cartel sobre el video). */}
                {modo === 'vod' && (
                  <button
                    type="button"
                    onClick={volverAlVivo}
                    className="flex h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white"
                  >
                    <SignalIcon className="h-4 w-4" aria-hidden="true" /> Volver a la TV
                  </button>
                )}
                <div className="relative flex items-center">
                  {copiado && (
                    <span
                      role="status"
                      className="absolute -top-8 left-0 whitespace-nowrap rounded bg-slate-950 px-2 py-1 text-xs font-semibold"
                    >
                      ¡Link copiado!
                    </span>
                  )}
                  <BotonIcono onClick={compartir} aria-label="Compartir este partido" title="Compartir">
                    <ShareIcon className="h-5 w-5" aria-hidden="true" />
                  </BotonIcono>
                  <BotonIcono
                    onClick={repetir}
                    disabled={!listo || repitiendo}
                    aria-label="Repetición: últimos 10 segundos en cámara lenta"
                    title="Repetición (últimos 10 s en cámara lenta)"
                  >
                    <ArrowPathIcon className="h-5 w-5" aria-hidden="true" />
                  </BotonIcono>
                  {/* Volumen: click en el parlante abre la barra para subir/bajar; tocar de nuevo la cierra. */}
                  <div className="relative">
                    <BotonIcono
                      onClick={() => setVolumenAbierto((v) => !v)}
                      aria-label="Volumen"
                      aria-expanded={volumenAbierto}
                      title="Volumen"
                    >
                      {silenciado || volumen === 0 ? (
                        <SpeakerXMarkIcon className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <SpeakerWaveIcon className="h-5 w-5" aria-hidden="true" />
                      )}
                    </BotonIcono>
                    {volumenAbierto && (
                      <div className="absolute bottom-full right-0 z-30 mb-2 flex items-center gap-2 rounded-xl bg-slate-950/95 px-3 py-2 shadow-xl ring-1 ring-white/15">
                        <button
                          type="button"
                          onClick={alternarSonido}
                          className="rounded p-1 hover:bg-white/10"
                          aria-label={silenciado ? 'Activar sonido' : 'Silenciar'}
                        >
                          {silenciado ? <SpeakerXMarkIcon className="h-4 w-4" aria-hidden="true" /> : <SpeakerWaveIcon className="h-4 w-4" aria-hidden="true" />}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={silenciado ? 0 : volumen}
                          onChange={(e) => cambiarVolumen(Number(e.target.value))}
                          aria-label="Nivel de volumen"
                          className="h-1.5 w-28 cursor-pointer accent-red-500"
                        />
                        <span className="w-7 text-right text-2xs tabular-nums text-slate-300">{silenciado ? 0 : volumen}</span>
                      </div>
                    )}
                  </div>
                  {!apaisado && (
                    <BotonIcono
                      onClick={pantallaCompleta}
                      aria-label={expandido ? 'Salir de pantalla completa' : 'Pantalla completa'}
                    >
                      {expandido ? (
                        <ArrowsPointingInIcon className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <ArrowsPointingOutIcon className="h-5 w-5" aria-hidden="true" />
                      )}
                    </BotonIcono>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Modal con todo lo del partido: equipos, resultado (a pedido, sin spoilear), competencia, fase, fecha y ficha. */}
          {infoAbierta && enPantalla && (
            <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="tv-info-titulo">
              <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setInfoAbierta(false)} aria-hidden="true" />
              <div className="relative w-full max-w-lg rounded-t-2xl bg-slate-900 p-5 text-slate-100 shadow-2xl ring-1 ring-white/10 sm:rounded-2xl">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-2xs font-bold uppercase tracking-wider text-slate-400">
                      {modo === 'vivo' ? 'En la TV ahora' : 'On demand'}
                    </p>
                    <h2 id="tv-info-titulo" className="truncate text-base font-bold">{nombreCompetencia(enPantalla)}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInfoAbierta(false)}
                    autoFocus
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg text-slate-300 hover:bg-white/10 hover:text-white"
                    aria-label="Cerrar"
                  >
                    ✕
                  </button>
                </div>

                <div className="rounded-xl bg-black/30 p-4">
                  <Marcador video={enPantalla} mostrarResultado={mostrarResultado} />
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  {enPantalla.fase?.nombre && (
                    <div>
                      <dt className="text-2xs uppercase tracking-wider text-slate-400">Fase</dt>
                      <dd className="font-semibold">{enPantalla.fase.nombre}</dd>
                    </div>
                  )}
                  {enPantalla.fecha && (
                    <div>
                      <dt className="text-2xs uppercase tracking-wider text-slate-400">Fecha</dt>
                      <dd className="font-semibold">{fechaCorta(enPantalla.fecha)}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-2xs uppercase tracking-wider text-slate-400">Duración</dt>
                    <dd className="font-semibold">{minutos(enPantalla.duracion)}</dd>
                  </div>
                  {numerosEnPantalla.vistas > 0 && (
                    <div>
                      <dt className="text-2xs uppercase tracking-wider text-slate-400">Reproducciones</dt>
                      <dd className="font-semibold tabular-nums">{numerosEnPantalla.vistas.toLocaleString('es-AR')}</dd>
                    </div>
                  )}
                  {modo === 'vivo' && actual && (
                    <div>
                      <dt className="text-2xs uppercase tracking-wider text-slate-400">En la TV</dt>
                      <dd className="font-semibold tabular-nums">
                        {hora(actual.desde)} – {hora(actual.hasta)}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="mt-5 flex flex-wrap gap-2">
                  {esPartido(enPantalla) && typeof enPantalla.marcadorLocal === 'number' && (
                    <button
                      type="button"
                      onClick={() => setMostrarResultado((v) => !v)}
                      aria-pressed={mostrarResultado}
                      className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20"
                    >
                      {mostrarResultado ? 'Ocultar resultado' : 'Ver resultado'}
                    </button>
                  )}
                  {esPartido(enPantalla) && (
                    <Link
                      to={`/partidos/${enPantalla._id}`}
                      className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-slate-200"
                    >
                      Ver ficha del partido →
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Con el mini reproductor no hay pantalla al lado de la cual charlar. En escritorio el
            chat no suma alto (absolute): toma el de la pantalla y scrollea adentro. */}
        {encendida && (
          <div className="relative min-w-0">
            {vod ? (
              // On demand cada uno lo mira en otro momento: comentarios del video, no la charla del canal.
              <ChatTv
                sala={`video:${vod._id}`}
                titulo={esPartido(vod) ? 'Comentarios del partido' : 'Comentarios del video'}
                taparPorSpoilers={esPartido(vod)}
                className="h-96 lg:absolute lg:inset-0 lg:h-auto"
              />
            ) : (
              <ChatTv
                sala={canalDelChat ? `canal:${canalDelChat._id}` : 'tv'}
                titulo={canalDelChat ? `Chat de ${canalDelChat.nombre}` : 'Chat general'}
                className="h-96 lg:absolute lg:inset-0 lg:h-auto"
              />
            )}
          </div>
        )}

        {guiaAbierta && (
        <div className="fixed inset-0 z-[60]">
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={cerrarGuia} aria-hidden="true" />
        <div
          ref={panelGuiaRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tv-guia-titulo"
          className="absolute inset-x-0 bottom-0 flex max-h-[80dvh] min-w-0 flex-col rounded-t-2xl border border-white/10 bg-slate-900 text-slate-100 shadow-2xl sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-96 sm:rounded-none sm:rounded-l-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <h2 id="tv-guia-titulo" className="text-sm font-bold uppercase tracking-wider text-slate-200">Guía</h2>
            <button
              type="button"
              onClick={cerrarGuia}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-lg text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Cerrar la guía"
            >
              ✕
            </button>
          </div>

          <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
            {/* Canales con lo que está al aire en cada uno; el elegido se despliega con su programación. */}
            <ul className="space-y-1">
              {alAirePorCanal.map((c) => {
                const activo = canal === c.valor;
                const enVivo = c.vivos.length > 0;
                const linea = enVivo
                  ? c.vivos[0].titulo
                  : c.soloVivo
                    ? 'Sin transmisión ahora'
                    : c.actual
                      ? titulo(c.actual.video)
                      : 'Sin programación';
                const abierto = expandidos.has(c.valor);
                const idProg = `tv-prog-${c.valor || 'todo'}`;
                return (
                  <li key={c.valor || 'todo'}>
                    {/* Tocar el canal sólo despliega/colapsa su programación; se cambia al tocar un partido. */}
                    <button
                      type="button"
                      onClick={() => alternarCanal(c.valor)}
                      aria-expanded={abierto}
                      aria-controls={idProg}
                      className={`flex w-full min-w-0 items-start gap-2 rounded-lg px-2 py-2 text-left text-sm transition ${
                        activo ? 'bg-white/10 ring-1 ring-white/20' : 'hover:bg-white/5'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          {enVivo && <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500" aria-label="en vivo" />}
                          <span className={`truncate font-bold ${activo ? 'text-white' : 'text-slate-200'}`}>{c.nombre}</span>
                          {mirandoCanal(c.valor) > 0 && (
                            <span className="shrink-0 text-2xs font-semibold tabular-nums text-slate-300">· {mirandoTexto(mirandoCanal(c.valor))}</span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-slate-300">{linea}</span>
                        {!enVivo && c.actual && (
                          <span className="mt-1 block h-1 overflow-hidden rounded bg-white/15">
                            <span
                              className="block h-full bg-red-600"
                              style={{ width: `${Math.min(100, ((ahora - c.actual.desde) / (c.actual.hasta - c.actual.desde)) * 100)}%` }}
                            />
                          </span>
                        )}
                        {!enVivo && c.sigue && (
                          <span className="mt-0.5 block truncate text-2xs text-slate-400">
                            {hora(c.sigue.desde)} · {titulo(c.sigue.video)}
                          </span>
                        )}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {activo && <span className="text-2xs font-bold uppercase text-red-400">Viendo</span>}
                        <span className={`text-slate-400 transition-transform ${abierto ? 'rotate-90' : ''}`} aria-hidden="true">›</span>
                      </span>
                    </button>

                    {abierto && c.soloVivo && (
                      <div id={idProg} className="mb-2 ml-2 border-l border-white/10 pl-1">
                        {c.vivos.length > 0 ? (
                          c.vivos.map((v) => (
                            <button
                              key={v.videoId}
                              type="button"
                              onClick={() => irA(c.valor)}
                              className="flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-white/5"
                            >
                              <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-500" aria-hidden="true" />
                              <span className="min-w-0 flex-1 truncate font-semibold text-white">{v.titulo}</span>
                              <span className="shrink-0 text-xs font-bold text-red-400">VIVO</span>
                            </button>
                          ))
                        ) : (
                          <p className="px-2 py-2 text-xs text-slate-400">Cuando empiece una transmisión, aparece acá.</p>
                        )}
                      </div>
                    )}

                    {abierto && !c.soloVivo && (
              <ol id={idProg} className="mb-2 ml-2 border-l border-white/10 pl-1">
                {c.emisiones.map((e) => {
                  const esActual = c.actual !== null && e.desde === c.actual.desde;
                  const yaPaso = e.hasta <= ahora;
                  const futuro = e.desde > ahora;
                  return (
                    <li key={`${e.desde}-${e.video._id}`}>
                      <button
                        type="button"
                        // Lo que está al aire → ese canal en vivo; lo ya emitido o lo que viene → on demand.
                        onClick={() => irA(c.valor, esActual ? undefined : e.video._id)}
                        title={futuro ? 'Todavía no se emitió: lo ves on demand desde el principio' : undefined}
                        className={`flex w-full min-w-0 gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-white/5 ${
                          esActual ? 'bg-red-500/15' : ''
                        }`}
                      >
                        <span className={`w-12 shrink-0 tabular-nums ${yaPaso ? 'text-slate-400' : 'text-slate-200'}`}>
                          {hora(e.desde)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate font-semibold ${yaPaso ? 'text-slate-400' : 'text-white'}`}>
                            {titulo(e.video)}
                          </span>
                          <span className="block truncate text-xs text-slate-400">{subtitulo(e.video)}</span>
                          {esActual && (
                            <span className="mt-1 block h-1 overflow-hidden rounded bg-white/15">
                              <span
                                className="block h-full bg-red-600"
                                style={{ width: `${Math.min(100, ((ahora - e.desde) / (e.hasta - e.desde)) * 100)}%` }}
                              />
                            </span>
                          )}
                        </span>
                        {esActual && <span className="shrink-0 text-xs font-bold text-red-400">AHORA</span>}
                        {!esActual && <span className="shrink-0 text-xs font-semibold text-slate-200">Ver</span>}
                      </button>
                    </li>
                  );
                })}
              </ol>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        </div>
        )}
      </div>

      {/* Catálogo en filas (Netflix): todo se ve on demand desde el principio. */}
      <div className="space-y-6 pt-2 sm:space-y-8 sm:pt-4">
        {filasCatalogo.map((f) => (
          <FilaCatalogo
            key={f.titulo}
            titulo={f.titulo}
            videos={f.videos}
            progreso={f.conProgreso ? progresoVod : undefined}
            onVer={verDesdeFila}
            onVerTodo={() => setFilaCompleta(f)}
            onQuitar={f.conProgreso ? quitarDeSeguir : undefined}
          />
        ))}
      </div>

      {filaCompleta && (
        <div className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-[#0b0f19]/95 backdrop-blur" role="dialog" aria-modal="true" aria-labelledby="tv-fila-completa">
          <div className="mx-auto max-w-6xl px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-4">
            <div className="sticky top-0 z-10 -mx-4 mb-4 flex items-center justify-between gap-3 bg-[#0b0f19]/90 px-4 py-3 backdrop-blur">
              <h2 id="tv-fila-completa" className="text-lg font-bold text-white sm:text-xl">
                {filaCompleta.titulo} <span className="text-sm font-semibold text-slate-400">· {filaCompleta.videos.length}</span>
              </h2>
              <button
                type="button"
                onClick={() => setFilaCompleta(null)}
                autoFocus
                className="flex h-9 w-9 items-center justify-center rounded-lg text-lg text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
              {(filaCompleta.conProgreso
                ? filaCompleta.videos.filter((v) => progresoVod(v) !== undefined)
                : filaCompleta.videos
              ).map((v) => (
                <TarjetaVideo
                  key={v._id}
                  video={v}
                  enGrilla
                  progreso={filaCompleta.conProgreso ? progresoVod(v) : undefined}
                  onVer={() => {
                    setFilaCompleta(null);
                    verDesdeFila(v._id);
                  }}
                  onQuitar={filaCompleta.conProgreso ? () => quitarDeSeguir(v._id) : undefined}
                />
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

export default TvPage;
