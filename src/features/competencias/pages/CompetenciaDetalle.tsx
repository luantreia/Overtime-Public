import React, { useCallback, useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CompetenciaService, type Competencia } from '../services/competenciaService';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { etiquetaTemporada, RankedService } from '../services/rankedService';
import { CertamenService, esLod } from '../services/certamenService';
import CategoriasCertamen from '../components/CategoriasCertamen';
import { PartidoService } from '../../partidos/services/partidoService';
import { TemporadaService } from '../services/temporadaService';
import { FaseService } from '../services/faseService';
import { JugadorCompetenciaService } from '../services/jugadorCompetenciaService';
import {
  PlayerRankedHistoryModal,
  CompetenciaHeader,
  CompetenciaInfoTab,
  CompetenciaPartidosTab,
  CompetenciaResultadosTab
} from '../components';
import { TablaRanking } from '../../leagueofdodgeball/components/TablaRanking';
import { type RankingScope } from '../components/RankingCardHeader';
import { BackButton, LoadingSpinner, useSmartBack } from '../../../shared/components';

const CompetenciaDetalle: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const goBack = useSmartBack('/competencias');
  const [searchParams, setSearchParams] = useSearchParams();

  // Tabs and Selections from URL
  const activeTab = (searchParams.get('tab') as 'info' | 'leaderboard' | 'partidos' | 'resultados') || 'info';
  const selectedTemporada = searchParams.get('temporada') || '';
  const selectedFase = searchParams.get('fase') || '';
  const selectedJugadorFilter = searchParams.get('jugadorFilter') || '';

  const updateParams = useCallback((params: Record<string, string | null>) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      Object.entries(params).forEach(([key, value]) => {
        if (value === null || value === '') next.delete(key);
        else next.set(key, value);
      });
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const { data: competencia, isLoading: loading, error: competenciaQueryError } = useQuery<Competencia>({
    queryKey: ['competencia', id],
    queryFn: () => {
      if (!id) throw new Error('ID de competencia no proporcionado');
      return CompetenciaService.getDetalle(id);
    },
    enabled: !!id,
  });
  const error = competenciaQueryError instanceof Error ? competenciaQueryError.message : competenciaQueryError ? String(competenciaQueryError) : null;
  const comp = competencia as any;
  usePageTitle(comp?.nombre, comp ? {
    description: comp.descripcion ||
      `${comp.nombre}: ${comp.tipo || 'competencia'} de dodgeball ${comp.modalidad || ''} ${comp.categoria || ''}${comp.organizacion?.nombre ? ` organizado por ${comp.organizacion.nombre}` : ''}. Fixture, resultados, posiciones y estadísticas.`,
    image: comp.foto,
    jsonLd: {
      '@type': 'SportsEvent',
      name: comp.nombre,
      sport: 'Dodgeball',
      startDate: comp.fechaInicio,
      endDate: comp.fechaFin,
      image: comp.foto,
      organizer: comp.organizacion?.nombre ? { '@type': 'Organization', name: comp.organizacion.nombre } : undefined,
    },
  } : {});

  // Si falla, la página sigue como una competencia suelta.
  const certamenId = competencia?.certamen?._id;
  const { data: certamen } = useQuery({
    queryKey: ['certamen', certamenId],
    queryFn: () => CertamenService.getById(certamenId!),
    enabled: !!certamenId,
  });

  const isRanked = competencia ? (competencia as any).rankedEnabled === true : false;

  // React Query for Leaderboard (season-filtered) — used in the leaderboard tab
  const {
    data: leaderboardData,
    isLoading: loadingLeaderboard
  } = useQuery({
    queryKey: ['leaderboard', id, selectedTemporada],
    queryFn: async () => {
      if (!competencia) return null;
      const modalidad = (competencia as any).modalidad || 'Foam';
      const categoria = (competencia as any).categoria || 'Libre';
      return RankedService.getLeaderboard({
        modalidad,
        categoria,
        competition: competencia.id,
        season: selectedTemporada || undefined,
        limit: 500
      });
    },
    enabled: !!competencia && isRanked && activeTab === 'leaderboard',
    staleTime: 0,
  });

  // React Query for global historical top-3 — used only in the info tab vitrina
  const {
    data: top3Data,
    isLoading: loadingTop3
  } = useQuery({
    queryKey: ['leaderboard-top3-global', id],
    queryFn: async () => {
      if (!competencia) return null;
      const modalidad = (competencia as any).modalidad || 'Foam';
      const categoria = (competencia as any).categoria || 'Libre';
      return RankedService.getLeaderboard({
        modalidad,
        categoria,
        competition: competencia.id,
        limit: 3
      });
    },
    enabled: !!competencia && isRanked && activeTab === 'info',
    staleTime: 5 * 60 * 1000,
  });

  // React Query for Jugadores Competencia
  const {
    data: jugadoresComp = []
  } = useQuery({
    queryKey: ['jugadores-competencia', id],
    queryFn: () => JugadorCompetenciaService.getByCompetencia(id!),
    enabled: !!id && !!competencia,
  });

  const leaderboard = leaderboardData?.items || [];
  const top3Leaderboard = top3Data?.items || [];

  // React Query for Temporadas
  const { data: temporadas = [] } = useQuery({
    // En una ranked la temporada es el cuarto del año, no la edición de un torneo.
    queryKey: ['temporadas', id, isRanked],
    queryFn: () => (isRanked ? RankedService.getTemporadas(id!) : TemporadaService.getByCompetencia(id!)),
    enabled: !!id && !!competencia,
  });
  // En las listas, cada temporada del ranking dice si está en curso o ya cerró.
  const opcionesTemporada = isRanked ? temporadas.map((t) => ({ ...t, nombre: etiquetaTemporada(t) })) : temporadas;

  // React Query for Fases
  const { data: fases = [] } = useQuery({
    queryKey: ['fases', selectedTemporada],
    queryFn: () => FaseService.getByTemporada(selectedTemporada),
    enabled: !isRanked && !!selectedTemporada && selectedTemporada !== 'global' && (activeTab === 'partidos' || activeTab === 'resultados'),
  });

  // React Query for Partidos
  const { data: fasePartidos = [], isLoading: loadingPartidos } = useQuery({
    queryKey: ['partidos', id, selectedTemporada, selectedFase, selectedJugadorFilter],
    queryFn: async () => {
      const extraFilters: Record<string, string> = {};
      if (selectedJugadorFilter) extraFilters.jugador = selectedJugadorFilter;

      if (selectedFase) {
        return PartidoService.getAll({ fase: selectedFase, ...extraFilters });
      }
      if (selectedTemporada && selectedTemporada !== 'global') {
        return PartidoService.getAll({
          temporadaId: selectedTemporada,
          competencia: id!,
          ...extraFilters
        });
      }
      return [];
    },
    enabled: !!id && !!competencia && (activeTab === 'partidos' || activeTab === 'resultados'),
  });

  // React Query for Fase Details (Brackets/Playoffs)
  const faseDetails = useMemo(() => {
    return fases.find(f => f._id === selectedFase) || null;
  }, [fases, selectedFase]);

  // Usado tanto por el tab de ranking como por el modal de historial del
  // jugador, para que ambos muestren la misma competencia/temporada.
  const leaderboardScope = useMemo<RankingScope>(() => {
    const competenciaNombre = (competencia as any)?.nombre || 'Competencia';
    const organizacionNombre = (competencia as any)?.organizacion?.nombre;
    const modalidad = (competencia as any)?.modalidad || 'Foam';
    return selectedTemporada && selectedTemporada !== 'global'
      ? {
          tipo: 'competencia-temporada',
          competenciaNombre,
          organizacionNombre,
          modalidad,
          temporadaNombre: temporadas.find((t: any) => t._id === selectedTemporada)?.nombre || 'Temporada',
        }
      : { tipo: 'competencia', competenciaNombre, organizacionNombre, modalidad };
  }, [competencia, selectedTemporada, temporadas]);

  // Modal Detail state
  const [selectedPlayer, setSelectedPlayer] = useState<{ id: string, name: string } | null>(null);
  const [busquedaLb, setBusquedaLb] = useState('');

  // Sync selectedPlayer with URL param
  useEffect(() => {
    const playerId = searchParams.get('player');
    const playerName = searchParams.get('playerName');
    if (playerId && playerName) {
      setSelectedPlayer({ id: playerId, name: playerName });
    } else {
      setSelectedPlayer(null);
    }
  }, [searchParams]);

  const handlePlayerClick = (player: { id: string, name: string }) => {
    updateParams({ player: player.id, playerName: player.name });
  };

  const closeModal = () => {
    updateParams({ player: null, playerName: null });
  };

  // Pick last season by default if none selected
  useEffect(() => {
    if (temporadas.length > 0) {
      const current = searchParams.get('temporada');
      // Un enlace viejo a una ranked puede traer el id de una temporada de torneo.
      const vieja = isRanked && current !== 'global' && !temporadas.some((t) => t._id === current);
      if (!current || vieja || (current === 'global' && activeTab !== 'leaderboard')) {
        updateParams({ temporada: temporadas[temporadas.length - 1]._id });
      }
    }
  }, [temporadas, isRanked, activeTab, searchParams, updateParams]);

  // En "Posiciones" no hacer elegir la fase a mano: tomar la primera que tiene tabla (liga o
  // grupos), o la primera que haya. Sin esto el hincha veía un select vacío y "Seleccioná una fase".
  useEffect(() => {
    if (activeTab !== 'resultados' || selectedFase || fases.length === 0) return;
    const conTabla = fases.find((f) => f.tipo === 'liga' || f.tipo === 'grupo') ?? fases[0];
    if (conTabla?._id) updateParams({ fase: conTabla._id });
  }, [activeTab, selectedFase, fases, updateParams]);

  // Effect to reset activeTab if 'resultados' is selected but competition is ranked
  useEffect(() => {
    if (isRanked && activeTab === 'resultados') {
      updateParams({ tab: 'info' });
    }
  }, [isRanked, activeTab, updateParams]);

  const edicion = certamen?.ediciones.find((e) => e.categorias.some((c) => c.temporada === selectedTemporada));
  const edicionId = edicion?._id;
  const enlaceCertamen = !certamen || certamen.categorias.length < 2 ? undefined
    : esLod(certamen) ? `/certamenes/${certamenId}`
    : edicionId ? `/certamenes/${certamenId}?edicion=${edicionId}` : undefined;
  const { data: anfitrionasSueltas } = useQuery({
    queryKey: ['anfitrionas', selectedTemporada],
    queryFn: () => CertamenService.anfitrionas(selectedTemporada),
    enabled: !!competencia && !isRanked && !certamenId && !!selectedTemporada && selectedTemporada !== 'global',
  });

  if (loading) {
    return <LoadingSpinner fullScreen message="Cargando competencia..." />;
  }

  if (error || !competencia) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="text-center">
          <p className="mb-4 text-red-600">Error al cargar competencia: {error || 'No encontrada'}</p>
          <BackButton fallback="/competencias" label="Volver a competencias" className="justify-center" />
        </div>
      </div>
    );
  }

  return (
    // Una sola vista: alto = pantalla − header − barra inferior (medidos por Navbar) − padding del <main>.
    // Encabezado y pestañas fijos; el contenido de la pestaña tiene su propio scroll.
    <div className="flex h-[calc(100dvh-var(--alto-header,3.5rem)-var(--alto-barra-inferior,4rem)-1.5rem)] flex-col lg:h-[calc(100dvh-var(--alto-header,4rem)-3rem)]">
      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-2">
        {/* Header */}
        <CompetenciaHeader
          competencia={competencia}
          isRanked={isRanked}
          onBack={goBack}
          enlaceCertamen={enlaceCertamen}
          anfitrionas={edicion?.anfitrionas ?? anfitrionasSueltas}
        />
        {certamen && <CategoriasCertamen certamen={certamen} competenciaId={id!} temporadaId={selectedTemporada} tab={activeTab} />}

        {/* Tabs */}
        <div className="shrink-0 overflow-x-auto border-b border-slate-200">
          <nav className="-mb-px flex space-x-6 whitespace-nowrap" aria-label="Tabs">
            <button
              onClick={() => updateParams({ tab: 'info' })}
              className={`${
                activeTab === 'info'
                  ? 'border-brand-500 text-brand-600'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
              } whitespace-nowrap border-b-2 py-2.5 px-1 text-sm font-medium`}
            >
              Información
            </button>
            <button
              onClick={() => updateParams({ tab: 'partidos' })}
              className={`${
                activeTab === 'partidos'
                  ? 'border-brand-500 text-brand-600'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
              } whitespace-nowrap border-b-2 py-2.5 px-1 text-sm font-medium`}
            >
              Partidos
            </button>
            {!isRanked && (
              <button
                onClick={() => updateParams({ tab: 'resultados' })}
                className={`${
                  activeTab === 'resultados'
                    ? 'border-brand-500 text-brand-600'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                } whitespace-nowrap border-b-2 py-2.5 px-1 text-sm font-medium`}
              >
                Posiciones
              </button>
            )}
            {isRanked && (
              <button
                onClick={() => updateParams({ tab: 'leaderboard' })}
                className={`${
                  activeTab === 'leaderboard'
                    ? 'border-brand-500 text-brand-600'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
                } whitespace-nowrap border-b-2 py-2.5 px-1 text-sm font-medium`}
              >
                Leaderboard
              </button>
            )}
          </nav>
        </div>

        {/* Content */}
        {/* Fondo con algo de textura, sin romper el estilo claro: degradé suave + grilla de puntos
            muy tenue (como una pizarra táctica) y un toque de la marca arriba. */}
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-gradient-to-b from-brand-50/60 via-white to-slate-50 shadow-sm"
          style={{
            backgroundImage:
              'radial-gradient(rgba(15,23,42,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(245,247,255,0.6), #ffffff 40%, #f8fafc)',
            backgroundSize: '16px 16px, 100% 100%',
          }}
        >
          {activeTab === 'info' && (
            <CompetenciaInfoTab
              competencia={competencia}
              isRanked={isRanked}
              jugadoresComp={jugadoresComp}
              top3Leaderboard={top3Leaderboard}
              loadingTop3={loadingTop3}
            />
          )}

          {activeTab === 'partidos' && (
            <CompetenciaPartidosTab
              temporadas={opcionesTemporada}
              selectedTemporada={selectedTemporada}
              onTemporadaChange={(id) => updateParams({ temporada: id, fase: null, jugadorFilter: null })}
              fases={fases}
              selectedFase={selectedFase}
              onFaseChange={(id) => updateParams({ fase: id })}
              loading={loadingPartidos}
              partidos={fasePartidos}
              onPartidoClick={(partidoId) => navigate(`/partidos/${partidoId}`)}
              isRanked={isRanked}
              jugadoresComp={jugadoresComp}
              selectedJugador={selectedJugadorFilter}
              onJugadorChange={(jid) => updateParams({ jugadorFilter: jid || null })}
            />
          )}

          {activeTab === 'resultados' && (
            <CompetenciaResultadosTab
              competenciaId={id!}
              temporadas={opcionesTemporada}
              selectedTemporada={selectedTemporada}
              onTemporadaChange={(id) => updateParams({ temporada: id, fase: null })}
              fases={fases}
              selectedFase={selectedFase}
              onFaseChange={(id) => updateParams({ fase: id })}
              loading={loadingPartidos}
              faseDetails={faseDetails}
              fasePartidos={fasePartidos}
              onPartidoClick={(partidoId) => navigate(`/partidos/${partidoId}`)}
            />
          )}

          {/* Igual que /ranking: buscador + temporada arriba (fijos) y la misma tabla compacta. */}
          {activeTab === 'leaderboard' && (
            <div className="flex h-full flex-col">
              <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-100 p-2">
                <label className="relative w-full sm:w-auto sm:max-w-xs sm:flex-1">
                  <span className="sr-only">Buscar jugador</span>
                  <input
                    type="search"
                    value={busquedaLb}
                    onChange={(e) => setBusquedaLb(e.target.value)}
                    placeholder="Buscar jugador…"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                </label>
                {temporadas.length > 0 && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600">
                    <span className="sr-only sm:not-sr-only">Temporada</span>
                    <select
                      value={selectedTemporada === 'global' ? '' : selectedTemporada || ''}
                      onChange={(e) => updateParams({ temporada: e.target.value || 'global' })}
                      className="rounded-lg border border-slate-300 bg-white py-1 pl-2 pr-7 text-xs"
                    >
                      <option value="">Histórico</option>
                      {opcionesTemporada.map((t: any) => (
                        <option key={t._id} value={t._id}>{t.nombre}</option>
                      ))}
                    </select>
                  </label>
                )}
                <span className="ml-auto text-2xs text-muted">{leaderboard.length} jugadores</span>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <TablaRanking items={leaderboard} cargando={loadingLeaderboard} filtro={busquedaLb} onJugador={handlePlayerClick} />
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedPlayer && (
        <PlayerRankedHistoryModal
          isOpen={!!selectedPlayer}
          onClose={closeModal}
          playerId={selectedPlayer.id}
          playerName={selectedPlayer.name}
          modalidad={(competencia as any).modalidad || 'Foam'}
          categoria={(competencia as any).categoria || 'Libre'}
          competenciaId={id!}
          seasonId={selectedTemporada}
          scope={leaderboardScope}
        />
      )}
    </div>
  );
};

export default CompetenciaDetalle;
