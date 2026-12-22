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

const hora = (ms: number) => new Date(ms).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
const fechaCorta = (f?: string) =>
  f ? new Date(f).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const esPartido = (v: VideoTv) => v.partidoId !== null;
const titulo = (v: VideoTv) =>
  (esPartido(v) ? `${v.equipoLocal?.nombre ?? 'Local'} vs ${v.equipoVisitante?.nombre ?? 'Visitante'}` : v.titulo || 'Video') +
  (v.parte ? ` · Parte ${v.parte.n}/${v.parte.de}` : '');
const subtitulo = (v: VideoTv) =>
  (esPartido(v) ? [nombreCompetencia(v), v.fase?.nombre, fechaCorta(v.fecha)] : [v.competencia?.nombre]).filter(Boolean).join(' · ');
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
const miniatura = (v: VideoTv) => `https://i.ytimg.com/vi/${v.partes?.[0]?.videoId ?? v.videoId}/mqdefault.jpg`;
const minutos = (s: number) => `${Math.max(1, Math.round(s / 60))} min`;

/** Tarjeta de video: miniatura 16:9, título, competencia y duración; barra de progreso si se empezó a ver. */
const TarjetaVideo: React.FC<{ video: VideoTv; progreso?: number; onVer: () => void }> = ({ video, progreso, onVer }) => (
  <li className="w-56 shrink-0 snap-start sm:w-64">
    <button
      type="button"
      onClick={onVer}
      className="group block w-full text-left focus:outline-none"
      aria-label={`Ver ${titulo(video)}`}
    >
      <span className="relative block overflow-hidden rounded-lg bg-slate-800 ring-1 ring-white/10 transition duration-200 group-hover:scale-[1.04] group-hover:ring-2 group-hover:ring-white/60 group-focus-visible:ring-2 group-focus-visible:ring-brand-400">
        <img src={miniatura(video)} alt="" loading="lazy" draggable={false} className="aspect-video w-full object-cover" />
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-2xs font-semibold tabular-nums text-white">
          {minutos(video.duracion)}
        </span>
        {progreso !== undefined && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
            <span className="block h-full bg-red-600" style={{ width: `${Math.min(100, Math.max(4, progreso * 100))}%` }} />
          </span>
        )}
      </span>
      <span className="mt-2 block truncate text-sm font-semibold text-white">{titulo(video)}</span>
      <span className="block truncate text-xs text-slate-400">{subtitulo(video)}</span>
    </button>
  </li>
);

/** Fila horizontal deslizable, con flechas en escritorio. */
const FilaCatalogo: React.FC<{ titulo: string; videos: VideoTv[]; progreso?: (v: VideoTv) => number | undefined; onVer: (id: string) => void }> = ({
  titulo: tituloFila,
  videos,
  progreso,
  onVer,
}) => {
  const pista = useRef<HTMLUListElement>(null);
  // Arrastre con el mouse (click y deslizar). Con el dedo ya desliza el scroll nativo.
  const arrastre = useRef({ activo: false, x: 0, scroll: 0, movido: 0 });
  if (videos.length === 0) return null;
  const mover = (dir: 1 | -1) => pista.current?.scrollBy({ left: dir * pista.current.clientWidth * 0.85, behavior: 'smooth' });
  const alApretar = (e: React.PointerEvent<HTMLUListElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !pista.current) return;
    arrastre.current = { activo: true, x: e.clientX, scroll: pista.current.scrollLeft, movido: 0 };
  };
  const alMover = (e: React.PointerEvent<HTMLUListElement>) => {
    const a = arrastre.current;
    const el = pista.current;
    if (!a.activo || !el) return;
    const dx = e.clientX - a.x;
    a.movido = Math.max(a.movido, Math.abs(dx));
    if (a.movido > 5) {
      // Mientras se arrastra, sin snap (pelea con el scroll manual) y con el puntero capturado.
      el.style.scrollSnapType = 'none';
      if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
      el.scrollLeft = a.scroll - dx;
    }
  };
  const alSoltar = () => {
    arrastre.current.activo = false;
    if (pista.current) pista.current.style.scrollSnapType = '';
  };
  return (
    <section className="group/fila relative min-w-0" aria-label={tituloFila}>
      <h2 className="mb-2 text-base font-bold text-white sm:text-lg">{tituloFila}</h2>
      <ul
        ref={pista}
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
        className="-mx-4 flex cursor-grab snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 select-none active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {videos.map((v) => (
          <TarjetaVideo key={v._id} video={v} progreso={progreso?.(v)} onVer={() => onVer(v._id)} />
        ))}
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

  const { data, isLoading, isError, error, refetch } = useQuery<CatalogoTv>({
    queryKey: ['tv', 'catalogo'],
    queryFn: async () => {
      const r = await fetchWithAuth<{ ahora: number; items: VideoTv[]; canales?: CanalTv[] }>('/tv/videos');
      return { items: r.items ?? [], canales: r.canales ?? [], desfase: (r.ahora ?? Date.now()) - Date.now() };
    },
    staleTime: 1000 * 60 * 5,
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
    document.body.style.backgroundColor = '#0b0f19';
    return () => {
      document.body.style.backgroundColor = anterior;
    };
  }, []);

  // Filas del catálogo (estilo Netflix): seguí viendo, recientes, finales y una por canal.
  const progresoVod = useCallback((v: VideoTv) => {
    const { segundo } = leerVod(v._id);
    if (!segundo) return undefined;
    return (segundo - v.inicio) / Math.max(1, v.duracion);
  }, []);
  const filasCatalogo = useMemo(() => {
    const filas: { titulo: string; videos: VideoTv[]; conProgreso?: boolean }[] = [];
    const seguir = items.filter((v) => progresoVod(v) !== undefined);
    filas.push({ titulo: 'Seguí viendo', videos: seguir, conProgreso: true });
    filas.push({ titulo: canal ? 'Lo último del canal' : 'Agregados recientemente', videos: catalogoCanal.slice(0, 20) });
    filas.push({
      titulo: 'Finales',
      videos: catalogoCanal.filter((v) => /final/i.test(v.fase?.nombre ?? '') && !/semi|cuarto|octavo/i.test(v.fase?.nombre ?? '')),
    });
    if (!canal) {
      for (const [valor, nombre] of canales) {
        if (canalesAdmin.find((c) => c.slug === valor)?.soloVivo) continue;
        filas.push({ titulo: nombre, videos: videosDelCanal(items, valor, canalesAdmin).slice(0, 20) });
      }
    }
    return filas;
  }, [items, canal, canales, canalesAdmin, catalogoCanal, progresoVod]);

  const verDesdeFila = (id: string) => {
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
    </header>
  );

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-slate-300">
        <TvIcon className="mr-2 h-6 w-6 animate-pulse" aria-hidden="true" /> Sintonizando Overtime TV…
      </div>
    );
  }

  if (isError || errorApi) {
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
  const claveEnPantalla = vod ? `vod-${vod._id}` : actual ? `${actual.desde}-${actual.video._id}` : null;
  const noDisponible = fallido !== null && fallido === claveEnPantalla;

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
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

      <div className="grid min-w-0 gap-3 sm:gap-4">
        <div
          ref={pantalla}
          className={`min-w-0 overflow-hidden bg-black text-white ${
            inmersivo ? 'fixed inset-0 z-50 flex flex-col' : 'relative rounded-xl'
          }`}
        >
          <div
            className={`relative w-full [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:h-full [&_iframe]:w-full ${
              inmersivo ? 'min-h-0 flex-1' : 'aspect-video'
            }`}
          >
            <div ref={contenedor} className="absolute inset-0" />

            {/* En vivo, una capa transparente evita pausar o adelantar clickeando el video;
                mientras está silenciado, tocarla activa el sonido. */}
            {modo === 'vivo' &&
              (silenciado && listo ? (
                <button
                  type="button"
                  onClick={alternarSonido}
                  className="absolute inset-0 z-[5] cursor-pointer"
                  aria-label="Activar sonido"
                />
              ) : (
                <div className="absolute inset-0 z-[5]" aria-hidden="true" />
              ))}

            <span
              className={`absolute left-2 top-2 z-10 max-w-[60%] truncate rounded px-2 py-0.5 text-xs font-bold uppercase tracking-wider sm:left-3 sm:top-3 ${
                modo === 'vivo' ? 'bg-brand-600' : 'bg-slate-800/90'
              }`}
            >
              {modo === 'vivo' ? `Repetición${enPantalla?.fecha ? ` · ${fechaCorta(enPantalla.fecha)}` : ''}` : 'On demand'}
            </span>

            {modo === 'vod' && (
              <button
                type="button"
                onClick={volverAlVivo}
                className="absolute right-2 top-2 z-10 flex items-center gap-1.5 rounded-lg bg-slate-950/80 px-3 py-1.5 text-xs font-semibold hover:bg-slate-950 sm:right-3 sm:top-3"
              >
                <SignalIcon className="h-4 w-4" aria-hidden="true" /> Volver a la TV
              </button>
            )}

            {repitiendo && (
              <span className="absolute left-1/2 top-10 z-10 -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/80 px-2 py-0.5 text-xs font-bold uppercase tracking-wider sm:top-3">
                Cámara lenta
              </span>
            )}

            {silenciado && listo && !noDisponible && (
              <button
                type="button"
                onClick={alternarSonido}
                className={`absolute left-2 z-10 flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1.5 text-xs font-semibold hover:bg-slate-950 sm:left-3 ${
                  modo === 'vod' ? 'bottom-14' : 'bottom-2 sm:bottom-3'
                }`}
              >
                <SpeakerXMarkIcon className="h-4 w-4" aria-hidden="true" /> Tocá para activar el sonido
              </button>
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

          {enPantalla && (
            <div
              className={`flex min-w-0 bg-slate-900 ${
                inmersivo ? 'items-center gap-2 px-2 py-1' : 'flex-col gap-2 px-3 py-3 sm:px-4'
              }`}
            >
              <div className="min-w-0 flex-1">
                <Marcador video={enPantalla} mostrarResultado={mostrarResultado} />
                {!inmersivo && <p className="mt-1 truncate text-center text-xs text-slate-400">{subtitulo(enPantalla)}</p>}
              </div>
              <div
                className={`flex shrink-0 items-center gap-1 ${
                  inmersivo ? '' : 'justify-between border-t border-white/10 pt-2'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setMostrarResultado((v) => !v)}
                  className="h-11 rounded-lg px-3 text-xs font-semibold text-slate-300 hover:bg-white/10"
                  aria-pressed={mostrarResultado}
                >
                  {mostrarResultado ? 'Ocultar resultado' : 'Resultado'}
                </button>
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
                  <BotonIcono onClick={alternarSonido} aria-label={silenciado ? 'Activar sonido' : 'Silenciar'}>
                    {silenciado ? (
                      <SpeakerXMarkIcon className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <SpeakerWaveIcon className="h-5 w-5" aria-hidden="true" />
                    )}
                  </BotonIcono>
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
              {!inmersivo && esPartido(enPantalla) && (
                <Link
                  to={`/partidos/${enPantalla._id}`}
                  className="border-t border-white/10 pt-2 text-center text-sm font-semibold text-brand-300 hover:underline"
                >
                  Ver ficha del partido →
                </Link>
              )}
            </div>
          )}
        </div>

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
          />
        ))}
      </div>
    </div>
  );
};

export default TvPage;
