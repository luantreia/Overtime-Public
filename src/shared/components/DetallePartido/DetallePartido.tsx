import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Tabs, tabId, tabPanelId } from 'overtime-kit';
import { ShareIcon } from '@heroicons/react/24/solid';
import { PartidoService } from '../../../features/partidos/services/partidoService';
import { formatDateTime, formatFechaPartido } from '../../../shared/utils/formatDate';
import { PlayerRankedHistoryModal } from '../../../features/competencias/components/PlayerRankedHistoryModal';
import { SharePartidoModal } from '../SharePartidoModal/SharePartidoModal';
import VideoPartido from '../VideoPartido/VideoPartido';
import { BackButton } from '../BackButton/BackButton';
import { motivoPorBaja } from '../../utils/partidoBaja';
import { extraerYoutubeId } from '../../utils/youtube';
import SetsPartido, { type SetData } from './SetsPartido';
import JugadoresPartido, { type JugadorPartido } from './JugadoresPartido';
import InfoPartido from './InfoPartido';

interface DetallePartidoProps {
  partidoId: string;
}

type Pestana = 'video' | 'sets' | 'jugadores' | 'info';
const ID_TABS = 'partido';

const ESTADOS: Record<string, string> = { programado: 'Programado', en_juego: 'En juego', finalizado: 'Finalizado', cancelado: 'Cancelado' };

const CONSULTA_ESCRITORIO = '(min-width: 1024px)';
const useEscritorio = () => {
  const [es, setEs] = useState(() => window.matchMedia?.(CONSULTA_ESCRITORIO)?.matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(CONSULTA_ESCRITORIO);
    if (!mq) return undefined;
    const alCambiar = () => setEs(mq.matches);
    alCambiar();
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);
  return es;
};

/**
 * Alto = pantalla − header − barra inferior (los mide la barra de navegación) − padding del
 * <main>. El `min-h` devuelve el scroll de página en pantallas muy bajas (celular acostado).
 */
const Marco: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex h-[calc(100dvh-var(--alto-header,3.5rem)-var(--alto-barra-inferior,4rem)-2rem)] min-h-[26rem] flex-col gap-2.5 lg:h-[calc(100dvh-var(--alto-header,4rem)-3rem)] lg:gap-3">
    {children}
  </div>
);

const Aviso: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Marco>
    <BackButton fallback="/partidos" className="min-h-[44px] shrink-0 self-start" />
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center">{children}</div>
  </Marco>
);

const LadoMarcador: React.FC<{ equipo?: any; nombre: string }> = ({ equipo, nombre }) => {
  const id = equipo?._id || equipo?.id;
  const clase = 'group flex min-w-0 flex-col items-center gap-1 text-center sm:flex-row sm:gap-3 sm:text-left';
  const contenido = (
    <>
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-100 bg-slate-50 p-1 sm:h-14 sm:w-14">
        <span className="absolute inset-0 flex items-center justify-center text-lg font-bold text-muted" aria-hidden="true">{nombre.charAt(0)}</span>
        {equipo?.escudo && (
          <img
            src={equipo.escudo}
            alt=""
            className="relative z-10 max-h-full max-w-full object-contain"
            onError={(e) => { (e.target as HTMLImageElement).classList.add('hidden'); }}
          />
        )}
      </span>
      <span title={nombre} className="line-clamp-2 min-w-0 max-w-full break-words text-sm font-semibold leading-tight text-slate-800 group-hover:text-brand-600 sm:text-lg">{nombre}</span>
    </>
  );
  return id ? <Link to={`/equipos/${id}`} className={`${clase} hover:underline`}>{contenido}</Link> : <div className={clase}>{contenido}</div>;
};

/**
 * Ficha del partido sin scroll de página: encabezado y marcador fijos, y el resto en pestañas que
 * se reparten el alto. En escritorio el video queda a la vista al lado de las pestañas.
 */
const DetallePartido: React.FC<DetallePartidoProps> = ({ partidoId }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showShare, setShowShare] = useState(false);
  const escritorio = useEscritorio();

  const { data: partido, isLoading: loading, error } = useQuery({
    queryKey: ['partido-detalle', partidoId],
    queryFn: async () => {
      const p = await PartidoService.getById(partidoId) as any;
      if (!p) return null;

      // Extract competencia ID
      p.competenciaId = p.competencia?._id || p.competencia?.id || (typeof p.competencia === 'string' ? p.competencia : undefined);

      // Detectar si es ranked
      const isRanked = p.isRanked || p.esRanked || p.tipo === 'ranked' || (p.competencia && p.competencia.rankedEnabled);
      p.esRanked = !!isRanked;

      // Cargar sets si no vienen poblados
      if (!p.sets || p.sets.length === 0) {
        const rawSets = await PartidoService.getSets(partidoId);
        const puntosPorSet = p.modalidad === 'Cloth' ? 2 : 1;
        p.sets = rawSets.map((s: any) => {
          const empate = s.ganadorSet === 'empate';
          // Los 3:00 del set más lo que se estiró en muerte súbita.
          const segundos = (s.duracionSetTimer || 0) + (s.duracionSuddenDeath || 0);
          return {
            numeroSet: s.numeroSet,
            marcadorLocal: s.ganadorSet === 'local' ? puntosPorSet : empate ? 1 : 0,
            marcadorVisitante: s.ganadorSet === 'visitante' ? puntosPorSet : empate ? 1 : 0,
            ganador: s.ganadorSet === 'local' ? 'local' : s.ganadorSet === 'visitante' ? 'visitante' : empate ? 'empate' : undefined,
            tiempo: segundos ? `${Math.floor(segundos / 60)}:${(segundos % 60).toString().padStart(2, '0')}` : undefined,
            tiempoEstimado: !!s.meta?.duracionEstimada
          };
        });
      }

      if (p.esRanked) {
        const mp = await PartidoService.getMatchPlayers(partidoId);
        const jugadoresMap = new Map();
        mp.forEach((m: any) => {
          const pid = m.playerId?._id || m.playerId;
          const current = jugadoresMap.get(pid);
          if (!current || m.temporadaId) jugadoresMap.set(pid, m);
        });

        const localColor = p.rankedMeta?.teamColors?.local || 'rojo';
        p.jugadores = Array.from(jugadoresMap.values()).map((m: any) => ({
          id: m.playerId?._id || m.playerId,
          nombre: m.playerId?.nombre || 'Desconocido',
          foto: m.playerId?.foto,
          equipo: m.teamColor === localColor ? 'local' : 'visitante',
          stats: { delta: m.delta }
        }));
      } else {
        const jp = await PartidoService.getJugadorPartido(partidoId);
        const localId = p.equipoLocal?._id || p.equipoLocal;

        p.jugadores = jp.map((j: any) => ({
          id: j.jugador?._id || j.jugador,
          nombre: j.jugador?.nombre || 'Jugador',
          foto: j.jugador?.foto,
          equipo: (j.equipo?._id || j.equipo) === localId ? 'local' : 'visitante',
          posicion: j.numero ? `#${j.numero}` : undefined,
          stats: j.stats || {
            puntos: j.puntos,
            asistencias: j.asistencias,
            rebotes: j.rebotes
          }
        }));
      }

      return p;
    },
    refetchInterval: (query) => {
      // El primer argumento en v5 es el objeto Query, los datos están en query.state.data
      const data = query.state.data as any;
      const estado = data?.estado?.toLowerCase() || '';
      // 'en_juego' es el valor real del enum de Partido; los otros quedan por datos viejos.
      return (estado === 'en_juego' || estado.includes('curso') || estado.includes('activa') || estado.includes('vivo')) ? 30000 : false;
    },
    refetchIntervalInBackground: false,
    staleTime: 5000,
  });

  const handlePlayerClick = (id: string, name: string) => {
    setSearchParams(prev => {
      prev.set('player', id);
      prev.set('playerName', name);
      return prev;
    }, { replace: true });
  };

  const closePlayerModal = () => {
    setSearchParams(prev => {
      prev.delete('player');
      prev.delete('playerName');
      return prev;
    }, { replace: true });
  };

  if (loading) {
    return (
      <Aviso>
        <div className="mb-4 h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        <p className="text-slate-600">Cargando detalles del partido...</p>
      </Aviso>
    );
  }
  if (error && !partido) {
    return <Aviso><p className="text-red-600">Error al cargar partido: {error instanceof Error ? error.message : String(error)}</p></Aviso>;
  }
  if (!partido) {
    return <Aviso><p className="text-slate-500">No se encontró la información del partido.</p></Aviso>;
  }

  const fechaTexto = partido.fechaConfirmada === false
    ? 'Fecha a confirmar'
    : partido.fecha && partido.hora
    ? formatDateTime(`${partido.fecha}T${partido.hora}`)
    : partido.fecha
    ? formatFechaPartido(partido.fecha)
    : 'Fecha no disponible';
  const nombreLocal = partido.equipoLocal?.nombre || 'Por definir';
  const nombreVisitante = partido.equipoVisitante?.nombre || 'Por definir';
  const sets = (partido.sets || []) as SetData[];
  const jugadores = (partido.jugadores || []) as JugadorPartido[];
  const porBaja = motivoPorBaja(partido);
  const hayVideo = Boolean(extraerYoutubeId(partido.videoUrl));

  // Las pestañas sin contenido no aparecen; en escritorio el video no es una pestaña.
  const pestanas: { id: Pestana; label: string }[] = [
    ...(hayVideo && !escritorio ? [{ id: 'video' as const, label: 'Video' }] : []),
    ...(sets.length > 0 ? [{ id: 'sets' as const, label: 'Sets' }] : []),
    ...(jugadores.length > 0 ? [{ id: 'jugadores' as const, label: 'Jugadores' }] : []),
    { id: 'info', label: 'Info' },
  ];
  const pestana = pestanas.find((p) => p.id === searchParams.get('tab'))?.id ?? pestanas[0].id;
  const elegir = (id: Pestana) =>
    setSearchParams((prev) => {
      prev.set('tab', id);
      return prev;
    }, { replace: true });
  const videoVisible = escritorio || pestana === 'video';
  const panel = (id: Pestana) => ({ role: 'tabpanel', id: tabPanelId(ID_TABS, id), 'aria-labelledby': tabId(ID_TABS, id) });
  const conPestanas = pestanas.length > 1;

  return (
    <Marco>
      <header className="flex shrink-0 items-center gap-2">
        <BackButton fallback="/partidos" className="min-h-[44px] shrink-0 pr-1" />
        <div className="min-w-0 flex-1 text-center">
          <h1 className={partido.nombre ? 'truncate text-sm font-bold text-slate-900 sm:text-base' : 'sr-only'}>
            {partido.nombre || `${nombreLocal} vs ${nombreVisitante}`}
          </h1>
          {!partido.nombre && partido.competencia?.nombre && (
            <p className="truncate text-sm font-semibold text-slate-800">{partido.competencia.nombre}</p>
          )}
          <p className="truncate text-xs text-slate-600">{fechaTexto}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowShare(true)}
          aria-label="Compartir"
          title="Compartir"
          className="flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-sm transition hover:bg-slate-50"
        >
          <ShareIcon className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline" aria-hidden="true">Compartir</span>
        </button>
      </header>

      <section aria-label="Marcador" className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm sm:gap-6 sm:px-6">
        <LadoMarcador equipo={partido.equipoLocal} nombre={nombreLocal} />
        <div className="text-center">
          <p className="whitespace-nowrap text-3xl font-black leading-none tabular-nums text-slate-900 sm:text-4xl">
            {(partido.estado ?? 'programado') === 'programado' || (porBaja && partido.estado === 'cancelado')
              ? <span className="text-xl text-muted">vs</span>
              : <>{partido.marcadorLocal ?? 0} <span className="text-muted" aria-hidden="true">–</span> {partido.marcadorVisitante ?? 0}</>}
          </p>
          <span className="mt-1.5 inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            {porBaja?.etiqueta ?? ESTADOS[partido.estado ?? 'programado'] ?? partido.estado}
          </span>
        </div>
        <div className="flex min-w-0 justify-center sm:justify-end sm:[&>*]:flex-row-reverse sm:[&>*]:text-right">
          <LadoMarcador equipo={partido.equipoVisitante} nombre={nombreVisitante} />
        </div>
        {porBaja && <p className="col-span-3 text-center text-xs text-slate-600">{porBaja.detalle}</p>}
        {/* Anuncia los cambios de marcador a lectores de pantalla mientras el partido está en juego
            (el refetch de arriba lo actualiza cada 30s). Fuera de juego queda vacío para no anunciar nada. */}
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {partido.estado === 'en_juego'
            ? `Marcador: ${nombreLocal} ${partido.marcadorLocal ?? 0}, ${nombreVisitante} ${partido.marcadorVisitante ?? 0}`
            : ''}
        </p>
      </section>

      {!escritorio && conPestanas && (
        <Tabs items={pestanas} value={pestana} onChange={elegir} idBase={ID_TABS} aria-label="Secciones del partido" variante="segmentado" fullWidth className="shrink-0" />
      )}

      <div className={`grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-3 ${hayVideo ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        {/* Siempre montado: al cambiar de pestaña se pausa, pero no pierde el minuto. */}
        {hayVideo && (
          <div {...(!escritorio && conPestanas ? panel('video') : {})} className={videoVisible ? 'min-h-0 min-w-0' : 'hidden'}>
            {/* La franja de abajo deja libre el botón flotante de comentarios: tapaba "pantalla completa". */}
            <VideoPartido url={partido.videoUrl} pausado={!videoVisible} className="h-full w-full pb-14 lg:pb-0" />
          </div>
        )}

        {pestana !== 'video' && (
          <div className="flex min-h-0 min-w-0 flex-col gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm sm:p-3">
            {escritorio && conPestanas && (
              <Tabs items={pestanas} value={pestana} onChange={elegir} idBase={ID_TABS} aria-label="Secciones del partido" variante="segmentado" fullWidth className="shrink-0" />
            )}
            <div {...(conPestanas ? panel(pestana) : {})} className="min-h-0 flex-1">
              {pestana === 'sets' && <SetsPartido sets={sets} local={nombreLocal} visitante={nombreVisitante} />}
              {pestana === 'jugadores' && (
                <JugadoresPartido
                  jugadores={jugadores}
                  local={nombreLocal}
                  visitante={nombreVisitante}
                  onJugador={partido.esRanked ? handlePlayerClick : undefined}
                />
              )}
              {pestana === 'info' && <InfoPartido partido={partido} />}
            </div>
          </div>
        )}
      </div>

      {/* Modal de Historial del Jugador */}
      {searchParams.get('player') && (
        <PlayerRankedHistoryModal
          isOpen={!!searchParams.get('player')}
          onClose={closePlayerModal}
          playerId={searchParams.get('player') || ''}
          playerName={searchParams.get('playerName') || ''}
          modalidad={partido.rankedMeta?.modalidad || partido.modalidad || 'Foam'}
          categoria={partido.rankedMeta?.categoria || partido.categoria || 'Libre'}
          competenciaId={partido.competenciaId || ''}
          seasonId={partido.rankedMeta?.temporadaId || (partido as any).temporadaId}
          scope={partido.competencia?.nombre ? {
            tipo: 'competencia',
            competenciaNombre: partido.competencia.nombre,
            modalidad: partido.rankedMeta?.modalidad || partido.modalidad || 'Foam',
          } : undefined}
        />
      )}

      <SharePartidoModal
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        partido={partido}
      />
    </Marco>
  );
};

export default DetallePartido;
