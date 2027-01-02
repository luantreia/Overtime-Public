import React, { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Overlay, TabPanel, Tabs } from 'overtime-kit';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { BackButton, CompetenciaCard, VideoFondoYoutube } from '../../../shared/components';
import { type CompetenciaEstadoVariante } from '../../../shared/utils/competenciaEstado';
import { SedeService } from '../../sedes/services/sedeService';
import { CompetenciaService, type Competencia } from '../services/competenciaService';
import { agruparCompetencias } from '../utils/agruparCompetencias';
import { OrganizacionService, type RedesSociales } from '../services/organizacionService';
import { AfiliacionService } from '../services/afiliacionService';
import AfiliacionesOrganizacion from '../components/organizacion/AfiliacionesOrganizacion';
import OrganizacionNueva, { EtiquetaNueva } from '../components/organizacion/OrganizacionNueva';
import CalendarioOrganizacion from '../components/organizacion/CalendarioOrganizacion';
import InicioOrganizacion from '../components/organizacion/InicioOrganizacion';
import SedesOrganizacion, { sedesDeOrganizacion } from '../components/organizacion/SedesOrganizacion';
import { nombreCorto, traerHistorial, traerProximos, traerUltimos } from '../components/organizacion/partidosOrganizacion';

const GRUPOS: { estado: CompetenciaEstadoVariante; titulo: string }[] = [
  { estado: 'en_curso', titulo: 'En curso' },
  { estado: 'proximamente', titulo: 'Próximas' },
  { estado: 'finalizada', titulo: 'Finalizadas' },
];

const PESTANAS = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'calendario', label: 'Calendario' },
  { id: 'ligas', label: 'Ligas' },
  { id: 'sedes', label: 'Sedes' },
] as const;
type Pestana = (typeof PESTANAS)[number]['id'];

const REDES: [keyof RedesSociales, string][] = [
  ['instagram', 'Instagram'],
  ['facebook', 'Facebook'],
  ['twitter', 'X'],
  ['tiktok', 'TikTok'],
  ['youtube', 'YouTube'],
];

const conProtocolo = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

// Alto = pantalla − header − barra inferior (medidos por Navbar) − padding del <main>.
// El mínimo devuelve el scroll de página en pantallas muy bajas (celular acostado, zoom 200%).
const MARCO =
  'mx-auto flex min-h-[26rem] h-[calc(100dvh-var(--alto-header,3.5rem)-var(--alto-barra-inferior,4rem)-1.5rem)] max-w-6xl flex-col gap-2.5 lg:h-[calc(100dvh-var(--alto-header,4rem)-3rem)]';

const Aviso: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex h-full items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center text-sm text-muted">
    <p>{children}</p>
  </div>
);

const OrganizacionDetalle: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const pestana: Pestana = PESTANAS.find((p) => p.id === params.get('tab'))?.id ?? 'inicio';
  // `replace`: la flecha de volver sale de la organización, no recorre las pestañas.
  const irA = (tab: Pestana) => setParams(tab === 'inicio' ? {} : { tab }, { replace: true });

  const [panel, setPanel] = useState<'info' | 'afiliaciones' | 'nueva' | null>(null);
  const botonNueva = useRef<HTMLButtonElement>(null);
  const botonInfo = useRef<HTMLButtonElement>(null);
  const botonAfiliaciones = useRef<HTMLButtonElement>(null);
  const cerrarPanel = () => {
    const boton = panel === 'info' ? botonInfo : panel === 'nueva' ? botonNueva : botonAfiliaciones;
    setPanel(null);
    // Overlay no devuelve el foco al cerrarse.
    setTimeout(() => boton.current?.focus(), 0);
  };

  const { data: organizacion, isLoading: cargandoOrg } = useQuery({
    queryKey: ['organizacion', id],
    queryFn: () => OrganizacionService.getById(id),
    enabled: !!id,
  });
  usePageTitle(organizacion?.nombre, organizacion ? {
    description: organizacion.descripcion ||
      `${organizacion.nombre}: organización de dodgeball. Ligas, torneos y competencias que organiza.`,
    image: organizacion.logoUrl,
    jsonLd: { '@type': 'SportsOrganization', name: organizacion.nombre, sport: 'Dodgeball', logo: organizacion.logoUrl, url: organizacion.sitioWeb || undefined },
  } : {});

  // Si falla, la página sigue sin mostrarlas.
  const { data: afiliaciones } = useQuery({
    queryKey: ['afiliaciones-organizacion', id],
    queryFn: () => AfiliacionService.deOrganizacion(id),
    enabled: !!id,
  });

  const { data: competencias = [], isLoading: cargandoComps, isLoadingError: errorComps } = useQuery({
    queryKey: ['competencias'],
    queryFn: () => CompetenciaService.getAll(),
    enabled: !!id,
  });
  const propias = useMemo(
    () => (competencias as Competencia[]).filter((c) => (c.organizacion?._id || c.organizacion?.id) === id),
    [competencias, id],
  );
  const grupos = useMemo(
    () => GRUPOS
      .map((g) => ({ ...g, competencias: agruparCompetencias(propias).filter((c) => c.variante === g.estado) }))
      .filter((g) => g.competencias.length > 0),
    [propias],
  );
  const vigentes = useMemo(() => grupos.filter((g) => g.estado !== 'finalizada').flatMap((g) => g.competencias), [grupos]);

  // Sin competencias no se pide nada: el listado sin filtro devolvería los partidos de todos.
  const ids = useMemo(() => propias.map((c) => c.id).sort(), [propias]);
  const hayIds = ids.length > 0;
  const proximos = useQuery({
    queryKey: ['organizacion-proximos', id, ids],
    queryFn: () => traerProximos(ids),
    enabled: hayIds && pestana === 'inicio',
  });
  // Entre temporadas no hay próximos: en su lugar van los últimos resultados.
  const sinProximos = proximos.data?.length === 0;
  const ultimos = useQuery({
    queryKey: ['organizacion-ultimos', id, ids],
    queryFn: () => traerUltimos(ids),
    enabled: hayIds && pestana === 'inicio' && sinProximos,
  });
  const historial = useQuery({
    queryKey: ['organizacion-historial', id, ids],
    queryFn: () => traerHistorial(ids),
    enabled: hayIds && (pestana === 'calendario' || pestana === 'sedes'),
  });
  const partidos = useMemo(() => historial.data ?? [], [historial.data]);

  const sedes = useQuery({
    queryKey: ['sedes'],
    queryFn: () => SedeService.getAll(),
    enabled: pestana === 'sedes',
  });
  // Actividades y sedes propias y de los afiliados. Si falla, queda lo de siempre.
  const agenda = useQuery({
    queryKey: ['organizacion-agenda', id],
    queryFn: () => AfiliacionService.agenda(id),
    enabled: !!id && pestana !== 'ligas',
  });
  const actividades = { semanales: agenda.data?.semanales ?? [], eventos: agenda.data?.eventos ?? [] };
  const origen = useMemo(() => new Map((agenda.data?.sedes ?? []).map((s) => [s._id, s.de])), [agenda.data]);
  const partidosPorSede = useMemo(() => {
    const m = new Map<string, number>();
    partidos.forEach((p) => { if (p.sede?._id) m.set(p.sede._id, (m.get(p.sede._id) ?? 0) + 1); });
    return m;
  }, [partidos]);
  const susSedes = useMemo(() => sedesDeOrganizacion(sedes.data ?? [], id, partidosPorSede, origen), [sedes.data, id, partidosPorSede, origen]);

  if (cargandoOrg || cargandoComps) {
    return <div className={MARCO}><Aviso>Cargando organización…</Aviso></div>;
  }
  if (!organizacion) {
    return (
      <div className={`${MARCO} items-center justify-center`}>
        <p className="text-red-600">No se pudo cargar la organización.</p>
        <Link to="/competencias?vista=organizaciones" className="rounded-lg bg-brand-600 px-4 py-2.5 text-white hover:bg-brand-700">
          Ver organizaciones
        </Link>
      </div>
    );
  }

  const redes = REDES.flatMap(([clave, nombre]) => {
    const url = organizacion.redesSociales?.[clave];
    return url ? [{ nombre, url: conProtocolo(url) }] : [];
  });
  const tieneInfo = !!(organizacion.descripcion || organizacion.sitioWeb);
  const tieneAfiliaciones = !!afiliaciones && [afiliaciones.afiliadoA, afiliaciones.equipos, afiliaciones.organizaciones].some((l) => l.length > 0);
  const enlace = 'inline-flex h-11 shrink-0 items-center text-xs font-medium text-slate-200 hover:text-white hover:underline';

  return (
    <div className={MARCO}>
      <header className="relative shrink-0 overflow-hidden rounded-xl bg-gradient-to-r from-slate-950 to-brand-900 text-white shadow-card">
        {/* No dibuja nada si la URL no es reconocible: queda el degradé. */}
        <VideoFondoYoutube url={organizacion.videoFondoUrl} />
        {/* Velo: sin esto el texto queda ilegible apenas el video tenga un plano claro. */}
        <div className="pointer-events-none absolute inset-0 bg-slate-950/60" />
        <div className="relative flex items-center gap-2 p-2.5 sm:gap-3 sm:p-4">
          <BackButton
            fallback="/competencias?vista=organizaciones"
            label=""
            aria-label="Volver"
            className="h-11 w-8 shrink-0 justify-center text-lg !text-white"
          />
          {organizacion.logoUrl && (
            <img src={organizacion.logoUrl} alt="" className="h-12 w-12 shrink-0 rounded-full bg-white object-contain p-0.5 sm:h-16 sm:w-16" />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="line-clamp-2 text-base font-black leading-tight sm:text-2xl">{organizacion.nombre}</h1>
            {(redes.length > 0 || tieneInfo || tieneAfiliaciones || organizacion.nueva) && (
              <div className="-mb-2.5 -mt-2 flex h-11 gap-3 overflow-x-auto overflow-y-hidden">
                {organizacion.nueva && (
                  <button ref={botonNueva} type="button" onClick={() => setPanel('nueva')} aria-label="Nueva: qué quiere decir" className={enlace}><EtiquetaNueva /></button>
                )}
                {tieneInfo && (
                  <button ref={botonInfo} type="button" onClick={() => setPanel('info')} className={enlace}>Info</button>
                )}
                {tieneAfiliaciones && (
                  <button ref={botonAfiliaciones} type="button" onClick={() => setPanel('afiliaciones')} className={enlace}>Afiliaciones</button>
                )}
                {redes.map((r) => (
                  <a key={r.nombre} href={r.url} target="_blank" rel="noopener noreferrer" className={enlace}>{r.nombre}</a>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <Tabs
        items={PESTANAS}
        value={pestana}
        onChange={irA}
        variante="segmentado"
        fullWidth
        idBase="org"
        aria-label="Secciones de la organización"
        className="shrink-0 [&>button]:px-1"
      />

      <TabPanel idBase="org" id={pestana} className="min-h-0 flex-1 focus:outline-none">
        {pestana === 'inicio' && (
          <InicioOrganizacion
            organizacion={organizacion.nombre}
            ligas={vigentes}
            partidos={(sinProximos ? ultimos.data : proximos.data) ?? []}
            sonResultados={sinProximos && (ultimos.data?.length ?? 0) > 0}
            cargando={proximos.isLoading || ultimos.isLoading}
            error={errorComps || proximos.isLoadingError || ultimos.isLoadingError}
            onVerLigas={() => irA('ligas')}
            agenda={agenda.data}
          />
        )}

        {pestana === 'calendario' && (
          historial.isLoading || agenda.isLoading ? <Aviso>Cargando calendario…</Aviso>
            : errorComps || historial.isLoadingError ? <Aviso>No se pudo cargar el calendario.</Aviso>
              : partidos.length + actividades.semanales.length + actividades.eventos.length === 0 ? <Aviso>Todavía no hay partidos ni actividades con fecha.</Aviso>
                : <CalendarioOrganizacion partidos={partidos} agenda={actividades} />
        )}

        {pestana === 'ligas' && (
          errorComps ? <Aviso>No se pudieron cargar las competencias.</Aviso>
            : grupos.length === 0 ? <Aviso>Esta organización todavía no tiene competencias.</Aviso>
              : (
                <div className="h-full space-y-4 overflow-y-auto overscroll-contain pb-14 lg:pb-2">
                  {grupos.map((g) => (
                    <section key={g.estado} aria-label={g.titulo}>
                      <h2 className="mb-1.5 text-sm font-bold text-slate-900">{g.titulo}</h2>
                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {g.competencias.map((c) => (
                          <CompetenciaCard key={c.id} competencia={c.esGrupo ? { id: c.id, nombre: c.nombre, descripcion: c.detalle } : { ...c.categorias[0], nombre: nombreCorto(c.nombre || 'Competencia', organizacion.nombre), organizacion: undefined }} variante={g.estado} onClick={() => navigate(c.enlace)} />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )
        )}

        {pestana === 'sedes' && (
          sedes.isLoading || historial.isLoading || agenda.isLoading ? <Aviso>Cargando sedes…</Aviso>
            : sedes.isLoadingError ? <Aviso>No se pudieron cargar las sedes.</Aviso>
              : susSedes.length === 0 ? <Aviso>Esta organización todavía no tiene sedes.</Aviso>
                : <SedesOrganizacion sedes={susSedes} partidosPorSede={partidosPorSede} origen={origen} />
        )}
      </TabPanel>

      {afiliaciones && (
        <Overlay isOpen={panel === 'afiliaciones'} onClose={cerrarPanel} presentacion="sheet" title="Afiliaciones">
          <AfiliacionesOrganizacion datos={afiliaciones} onIr={() => setPanel(null)} />
        </Overlay>
      )}

      <Overlay isOpen={panel === 'nueva'} onClose={cerrarPanel} presentacion="sheet" title="Organización nueva">
        <OrganizacionNueva organizacion={organizacion} />
      </Overlay>

      <Overlay isOpen={panel === 'info'} onClose={cerrarPanel} presentacion="sheet" title={organizacion.nombre}>
        <div className="space-y-3 p-4 text-sm text-slate-700">
          {organizacion.descripcion && <p className="whitespace-pre-line">{organizacion.descripcion}</p>}
          {organizacion.sitioWeb && (
            <a href={conProtocolo(organizacion.sitioWeb)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center font-semibold text-brand-700 hover:underline">
              Ir al sitio web
            </a>
          )}
        </div>
      </Overlay>
    </div>
  );
};

export default OrganizacionDetalle;
