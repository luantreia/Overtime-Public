import React, { useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueries } from '@tanstack/react-query';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { CompetenciaCard, VideoFondoYoutube } from '../../../shared/components';
import PartidoCard from '../../../shared/components/PartidoCard/PartidoCard';
import { extraerYoutubeId } from '../../../shared/utils/youtube';
import { CompetenciaService, type Competencia } from '../services/competenciaService';
import { OrganizacionService } from '../services/organizacionService';
import { SedeService } from '../../sedes/services/sedeService';
import { PartidoService, type Partido } from '../../partidos/services/partidoService';
import { mapEstadoVariante, type CompetenciaEstadoVariante } from '../../../shared/utils/competenciaEstado';

const GRUPOS: { estado: CompetenciaEstadoVariante; titulo: string }[] = [
  { estado: 'en_curso', titulo: 'En curso' },
  { estado: 'proximamente', titulo: 'Próximas' },
  { estado: 'finalizada', titulo: 'Finalizadas' },
];

const fechaHoraValue = (p: Partido): number => {
  const iso = p.fecha && p.hora ? `${p.fecha}T${p.hora}` : p.fecha;
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.getTime() : 0;
};

const OrganizacionDetalle: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: organizacion, isLoading: loadingOrg, error: errorOrg } = useQuery({
    queryKey: ['organizacion', id],
    queryFn: () => OrganizacionService.getById(id!),
    enabled: !!id,
  });
  usePageTitle(organizacion?.nombre, organizacion ? {
    description: organizacion.descripcion ||
      `${organizacion.nombre}: organización de dodgeball. Ligas, torneos y competencias que organiza.`,
    image: organizacion.logoUrl,
    jsonLd: { '@type': 'SportsOrganization', name: organizacion.nombre, sport: 'Dodgeball', logo: organizacion.logoUrl, url: organizacion.sitioWeb || undefined },
  } : {});

  const { data: sedes = [] } = useQuery({
    queryKey: ['sedes-organizacion', id],
    queryFn: () => SedeService.getByOrganizacion(id!),
    enabled: !!id,
  });

  const { data: competencias = [], isLoading: loadingComps } = useQuery({
    queryKey: ['competencias'],
    queryFn: () => CompetenciaService.getAll(),
    enabled: !!id,
  });

  const competenciasOrg = useMemo(
    () => (competencias as Competencia[]).filter(c => (c.organizacion?._id || c.organizacion?.id) === id),
    [competencias, id]
  );

  const gruposCompetencias = useMemo(() => {
    return GRUPOS.map(({ estado, titulo }) => ({
      titulo,
      competencias: competenciasOrg.filter(c => mapEstadoVariante(c.estado) === estado),
    }));
  }, [competenciasOrg]);

  // Solo pedimos partidos de competencias activas o próximas: acotamos la cantidad de
  // requests en paralelo y evitamos traer historial de competencias finalizadas hace tiempo.
  const competenciasActivas = useMemo(
    () => competenciasOrg.filter(c => { const v = mapEstadoVariante(c.estado); return v === 'en_curso' || v === 'proximamente'; }),
    [competenciasOrg]
  );

  const partidosQueries = useQueries({
    queries: competenciasActivas.map((c) => ({
      queryKey: ['partidos-competencia', c.id],
      queryFn: () => PartidoService.getByCompetenciaId(c.id),
      enabled: !!id,
    })),
  });

  const loadingPartidos = partidosQueries.some(q => q.isLoading);
  const todosPartidos = useMemo(
    () => partidosQueries.flatMap(q => (q.data as Partido[] | undefined) ?? []),
    [partidosQueries]
  );

  const resultadosRecientes = useMemo(
    () =>
      todosPartidos
        .filter(p => p.estado === 'finalizado')
        .sort((a, b) => fechaHoraValue(b) - fechaHoraValue(a))
        .slice(0, 5),
    [todosPartidos]
  );

  const proximosPartidos = useMemo(
    () =>
      todosPartidos
        .filter(p => p.estado === 'programado' || p.estado === 'en_juego')
        .sort((a, b) => fechaHoraValue(a) - fechaHoraValue(b))
        .slice(0, 5),
    [todosPartidos]
  );

  if (loadingOrg || loadingComps) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="text-center">
          <div className="mb-4 h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600 mx-auto"></div>
          <p className="text-slate-600">Cargando organización...</p>
        </div>
      </div>
    );
  }

  if (errorOrg || !organizacion) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="text-center">
          <p className="mb-4 text-red-600">No se pudo cargar la organización.</p>
          <button
            onClick={() => navigate('/competencias?vista=organizaciones')}
            className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700"
          >
            Volver a organizaciones
          </button>
        </div>
      </div>
    );
  }

  // Solo pasamos a header con video si la URL cargada es reconocible: una mal pegada tiene que
  // dejar el header claro de siempre, no un bloque negro vacío.
  const tieneVideo = !!extraerYoutubeId(organizacion.videoFondoUrl);

  return (
    <div className="min-h-dvh bg-slate-50 py-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <button
          onClick={() => navigate('/competencias?vista=organizaciones')}
          className="mb-4 text-sm text-slate-500 hover:text-slate-700 flex items-center gap-1"
        >
          ← Volver a organizaciones
        </button>

        <div
          className={`relative mb-8 overflow-hidden rounded-2xl shadow-card ${
            tieneVideo ? 'bg-slate-900' : 'border border-slate-200 bg-white'
          }`}
        >
          {tieneVideo && (
            <>
              <VideoFondoYoutube url={organizacion.videoFondoUrl} />
              {/* Velo oscuro: sin esto el texto queda ilegible apenas el video tenga un plano claro. */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-slate-950/30" />
            </>
          )}
          <div
            className={`relative flex gap-4 p-6 ${
              tieneVideo ? 'min-h-[240px] items-end sm:min-h-[300px]' : 'items-start'
            }`}
          >
            {organizacion.logoUrl && (
              <img
                src={organizacion.logoUrl}
                alt={`Logo de ${organizacion.nombre}`}
                className={`h-16 w-16 shrink-0 rounded-full object-cover ${
                  tieneVideo ? 'ring-2 ring-white/70' : ''
                }`}
              />
            )}
            <div>
              <h1 className={`text-3xl font-bold ${tieneVideo ? 'text-white' : 'text-slate-900'}`}>
                {organizacion.nombre}
              </h1>
              {organizacion.descripcion && (
                <p className={`mt-1 ${tieneVideo ? 'text-slate-200' : 'text-slate-600'}`}>
                  {organizacion.descripcion}
                </p>
              )}
              {(organizacion.sitioWeb || (organizacion.redesSociales && Object.values(organizacion.redesSociales).some(Boolean))) && (
                <div className="mt-2">
                  <p className={`mb-1.5 text-xs ${tieneVideo ? 'text-slate-300' : 'text-slate-500'}`}>
                    <span className={`font-semibold ${tieneVideo ? 'text-white' : 'text-slate-600'}`}>¿Querés participar?</span> Contactalos por acá:
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    {organizacion.sitioWeb && (
                      <a
                        href={organizacion.sitioWeb.startsWith('http') ? organizacion.sitioWeb : `https://${organizacion.sitioWeb}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`text-sm hover:underline ${tieneVideo ? 'text-brand-200' : 'text-brand-600'}`}
                      >
                        Sitio web
                      </a>
                    )}
                    {([
                      ['instagram', 'Instagram'],
                      ['facebook', 'Facebook'],
                      ['twitter', 'X / Twitter'],
                      ['tiktok', 'TikTok'],
                      ['youtube', 'YouTube'],
                    ] as const).map(([key, label]) => {
                      const url = organizacion.redesSociales?.[key];
                      if (!url) return null;
                      return (
                        <a
                          key={key}
                          href={url.startsWith('http') ? url : `https://${url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`text-sm hover:underline ${tieneVideo ? 'text-brand-200' : 'text-brand-600'}`}
                        >
                          {label}
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sedes */}
        {sedes.length > 0 && (
          <div className="mb-10">
            <h2 className="mb-3 text-lg font-semibold text-slate-900">Sedes</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sedes.map((sede) => (
                <button
                  key={sede.id}
                  onClick={() => navigate(`/sedes/${sede.id}`)}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-card hover:border-brand-300 transition-colors"
                >
                  <p className="font-semibold text-slate-900">{sede.nombre}</p>
                  {sede.direccion && <p className="mt-0.5 text-sm text-slate-500">{sede.direccion}</p>}
                  {sede.canchas && sede.canchas.length > 0 && (
                    <p className="mt-2 text-xs text-muted">{sede.canchas.join(' · ')}</p>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Novedades */}
        {!loadingPartidos && (resultadosRecientes.length > 0 || proximosPartidos.length > 0) && (
          <div className="mb-10 grid gap-6 lg:grid-cols-2">
            {proximosPartidos.length > 0 && (
              <div>
                <h2 className="mb-3 text-lg font-semibold text-slate-900">Próximos partidos</h2>
                <div className="grid gap-4">
                  {proximosPartidos.map((partido) => (
                    <PartidoCard
                      key={partido.id}
                      partido={partido}
                      onClick={() => navigate(`/partidos/${partido.id}`)}
                    />
                  ))}
                </div>
              </div>
            )}
            {resultadosRecientes.length > 0 && (
              <div>
                <h2 className="mb-3 text-lg font-semibold text-slate-900">Resultados recientes</h2>
                <div className="grid gap-4">
                  {resultadosRecientes.map((partido) => (
                    <PartidoCard
                      key={partido.id}
                      partido={partido}
                      onClick={() => navigate(`/partidos/${partido.id}`)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Competencias agrupadas por estado */}
        {competenciasOrg.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-500">Esta organización todavía no tiene competencias.</p>
          </div>
        ) : (
          gruposCompetencias
            .filter(g => g.competencias.length > 0)
            .map(({ titulo, competencias: comps }) => (
              <div key={titulo} className="mb-10">
                <h2 className="mb-3 text-lg font-semibold text-slate-900">{titulo}</h2>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {comps.map((competencia) => (
                    <CompetenciaCard
                      key={competencia.id}
                      competencia={competencia}
                      variante={mapEstadoVariante(competencia.estado)}
                      onClick={() => navigate(`/competencias/${competencia.id}`)}
                    />
                  ))}
                </div>
              </div>
            ))
        )}
      </div>
    </div>
  );
};

export default OrganizacionDetalle;
