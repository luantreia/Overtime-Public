import React, { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { BackButton } from '../../../shared/components';
import SedeMap from '../../../shared/components/SedeMap/SedeMap';
import { SedeService } from '../services/sedeService';
import { PartidoService, type Partido } from '../../partidos/services/partidoService';
import { fetchWithAuth } from '../../../utils/apiClient';

/**
 * Sede en una sola vista (sin scroll de página). Cada sección es un panel con scroll propio.
 * - Escritorio: encabezado en una línea + grilla de 3×2 paneles.
 * - Celular: encabezado compacto + pestañas (Partidos · Actividades · Sede).
 *
 * Secciones: organización y equipos de la sede, Overtime TV en esta cancha (próximamente),
 * próximos partidos, últimos partidos, actividades recurrentes, actividades y eventos.
 *
 * Las actividades salen de GET /actividades/publicas y /actividades-recurrentes/publicas: sin
 * sesión, sólo las marcadas como públicas.
 */

type Actividad = {
  _id: string;
  nombre: string;
  tipo: 'lod' | 'recreativo' | 'jornada' | 'evento' | 'taller';
  fechaInicio: string;
  fechaFin: string;
  descripcion?: string;
  visibilidadPublica?: boolean;
};
type ActividadRecurrente = {
  _id: string;
  nombre: string;
  tipo: string;
  diaSemana: number | string;
  horaInicio: string;
  horaFin: string;
  visibilidadPublica?: boolean;
};

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const ETIQUETA_TIPO: Record<string, string> = { lod: 'Ranked', recreativo: 'Recreativo', jornada: 'Jornada', evento: 'Evento', taller: 'Taller' };

const fechaHoraValue = (p: Partido): number => {
  const iso = p.fecha && p.hora ? `${p.fecha}T${p.hora}` : p.fecha;
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.getTime() : 0;
};
const fechaCorta = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
const horaDe = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '');
const nombreDia = (d: number | string) => (typeof d === 'number' ? DIAS[d] ?? String(d) : String(d).charAt(0).toUpperCase() + String(d).slice(1));

// ── Piezas ──────────────────────────────────────────────────────────────────
const Panel = ({ titulo, extra, children, className = '' }: { titulo: string; extra?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section aria-label={titulo} className={`flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
      <h2 className="text-sm font-bold text-slate-900">{titulo}</h2>
      {extra}
    </header>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">{children}</div>
  </section>
);

const Vacio = ({ texto }: { texto: string }) => <p className="px-2 py-3 text-sm text-muted">{texto}</p>;

const PartidoMini = ({ p, conResultado }: { p: Partido; conResultado?: boolean }) => {
  const id = p._id || p.id;
  return (
    <li>
      <Link to={`/partidos/${id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50">
        <span className="w-14 shrink-0 text-2xs leading-tight text-muted">
          {p.estado === 'en_juego' ? (
            <span className="rounded bg-red-600 px-1.5 py-0.5 font-black uppercase text-white">Vivo</span>
          ) : (
            <>
              <span className="block font-semibold uppercase">{fechaCorta(p.fecha)}</span>
              {!conResultado && <span className="block tabular-nums">{p.hora || horaDe(p.fecha)}</span>}
            </>
          )}
        </span>
        <span className="min-w-0 flex-1 text-sm">
          {[
            { eq: p.equipoLocal, pts: p.marcadorLocal },
            { eq: p.equipoVisitante, pts: p.marcadorVisitante },
          ].map(({ eq, pts }, i) => (
            <span key={i} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{eq?.nombre || 'A definir'}</span>
              {conResultado && <span className="font-bold tabular-nums text-slate-900">{pts ?? 0}</span>}
            </span>
          ))}
          {p.competencia?.nombre && <span className="block truncate text-2xs text-muted">{p.competencia.nombre}</span>}
        </span>
      </Link>
    </li>
  );
};

// ── Página ──────────────────────────────────────────────────────────────────
const SedeDetalle: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [pestana, setPestana] = useState<'partidos' | 'actividades' | 'sede'>('partidos');
  const [filtroAct, setFiltroAct] = useState<'todas' | 'eventos'>('todas');

  const { data: sede, isLoading, error } = useQuery({
    queryKey: ['sede', id],
    queryFn: () => SedeService.getById(id!),
    enabled: !!id,
  });
  usePageTitle(sede?.nombre, sede ? { description: `${sede.nombre}: sede de dodgeball. Partidos, actividades y eventos en esta sede.` } : {});

  const { data: partidos = [], isLoading: loadingPartidos } = useQuery({
    queryKey: ['partidos-sede', id],
    queryFn: () => PartidoService.getAll({ sede: id }),
    enabled: !!id,
  });

  // Actividades: hoy requieren sesión; si falla, se informa en el panel sin romper la página.
  const desde = useMemo(() => new Date(Date.now() - 86400000).toISOString(), []);
  const actividadesQ = useQuery({
    queryKey: ['actividades-sede', id],
    queryFn: () => fetchWithAuth<Actividad[]>(`/actividades/publicas?sede=${id}&desde=${encodeURIComponent(desde)}`),
    enabled: !!id,
    retry: false,
  });
  const recurrentesQ = useQuery({
    queryKey: ['actividades-recurrentes-sede', id],
    queryFn: () => fetchWithAuth<ActividadRecurrente[]>(`/actividades-recurrentes/publicas?sede=${id}`),
    enabled: !!id,
    retry: false,
  });

  const lista = partidos as Partido[];
  const proximos = lista
    .filter((p) => p.estado === 'programado' || p.estado === 'en_juego')
    .sort((a, b) => fechaHoraValue(a) - fechaHoraValue(b));
  const ultimos = lista
    .filter((p) => p.estado === 'finalizado')
    .sort((a, b) => fechaHoraValue(b) - fechaHoraValue(a))
    .slice(0, 20);

  const publicas = <T extends { visibilidadPublica?: boolean }>(xs?: T[]) => (xs ?? []).filter((x) => x.visibilidadPublica !== false);
  const actividades = publicas(actividadesQ.data);
  const actividadesFiltradas = filtroAct === 'eventos' ? actividades.filter((a) => a.tipo === 'evento') : actividades;
  const recurrentes = publicas(recurrentesQ.data).sort(
    (a, b) => (Number(a.diaSemana) || 0) - (Number(b.diaSemana) || 0) || a.horaInicio.localeCompare(b.horaInicio)
  );

  if (!id || isLoading || error || !sede) {
    return (
      <div className="flex min-h-[50dvh] items-center justify-center text-center">
        {isLoading ? (
          <div>
            <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
            <p className="text-slate-600">Cargando sede...</p>
          </div>
        ) : (
          <div>
            <p className="mb-4 text-red-600">{!id ? 'ID de sede no proporcionado' : 'No se pudo cargar la sede.'}</p>
            <BackButton fallback="/sedes" label="Volver" className="justify-center" />
          </div>
        )}
      </div>
    );
  }

  const organizacion = sede.organizacion && typeof sede.organizacion === 'object' ? sede.organizacion : undefined;
  const equipoDuenio = sede.equipo && typeof sede.equipo === 'object' ? sede.equipo : undefined;
  const compartida = sede.compartidaCon ?? [];
  const ETIQUETA_USO: Record<string, string> = { local: 'Local', jornadas: 'Jornadas', eventos: 'Eventos', actividades: 'Actividades' };
  const hayMapa = sede.coordenadas?.lat != null && sede.coordenadas?.lng != null;

  // ── Contenido de cada panel (se reusa en escritorio y en las pestañas del celular) ──
  const panelProximos = (
    <Panel titulo="Próximos partidos" extra={proximos.length > 0 && <span className="text-2xs text-muted">{proximos.length}</span>}>
      {loadingPartidos ? <Vacio texto="Cargando…" /> : proximos.length === 0 ? <Vacio texto="No hay partidos programados por ahora." /> : (
        <ul>{proximos.map((p) => <PartidoMini key={p._id || p.id} p={p} />)}</ul>
      )}
    </Panel>
  );
  const panelUltimos = (
    <Panel titulo="Últimos partidos">
      {loadingPartidos ? <Vacio texto="Cargando…" /> : ultimos.length === 0 ? <Vacio texto="Todavía no se jugaron partidos acá." /> : (
        <ul>{ultimos.map((p) => <PartidoMini key={p._id || p.id} p={p} conResultado />)}</ul>
      )}
    </Panel>
  );
  const sinSesion = (q: { isError: boolean }) => q.isError;
  const panelRecurrentes = (
    <Panel titulo="Actividades recurrentes">
      {recurrentesQ.isLoading ? <Vacio texto="Cargando…" /> : sinSesion(recurrentesQ) ? (
        <Vacio texto="No pudimos cargar las actividades. Probá de nuevo en un rato." />
      ) : recurrentes.length === 0 ? <Vacio texto="No hay actividades fijas cargadas." /> : (
        <ul className="space-y-1">
          {recurrentes.map((r) => (
            <li key={r._id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
              <span className="w-20 shrink-0 text-xs font-bold text-slate-700">{nombreDia(r.diaSemana)}</span>
              <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{r.nombre}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted">{r.horaInicio}–{r.horaFin}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
  const panelActividades = (
    <Panel
      titulo="Actividades y eventos"
      extra={
        <div role="group" aria-label="Filtrar" className="flex rounded-md bg-slate-100 p-0.5 text-2xs font-semibold">
          {(['todas', 'eventos'] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filtroAct === f}
              onClick={() => setFiltroAct(f)}
              className={`rounded px-2 py-0.5 ${filtroAct === f ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              {f === 'todas' ? 'Todas' : 'Eventos'}
            </button>
          ))}
        </div>
      }
    >
      {actividadesQ.isLoading ? <Vacio texto="Cargando…" /> : sinSesion(actividadesQ) ? (
        <Vacio texto="No pudimos cargar las actividades. Probá de nuevo en un rato." />
      ) : actividadesFiltradas.length === 0 ? (
        <Vacio texto={filtroAct === 'eventos' ? 'No hay eventos próximos.' : 'No hay actividades próximas.'} />
      ) : (
        <ul className="space-y-1">
          {actividadesFiltradas.map((a) => (
            <li key={a._id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
              <span className="w-14 shrink-0 text-2xs leading-tight text-muted">
                <span className="block font-semibold uppercase">{fechaCorta(a.fechaInicio)}</span>
                <span className="block tabular-nums">{horaDe(a.fechaInicio)}</span>
              </span>
              <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{a.nombre}</span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold ${a.tipo === 'evento' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                {ETIQUETA_TIPO[a.tipo] ?? a.tipo}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
  const panelSede = (
    <Panel titulo="La sede">
      <div className="flex h-full flex-col gap-3">
        <div className="space-y-2 px-1">
          {organizacion && (
            <p className="text-sm text-slate-700">
              Sede de{' '}
              <Link to={`/organizaciones/${organizacion._id}`} className="font-semibold text-brand-600 hover:underline">
                {organizacion.nombre}
              </Link>
            </p>
          )}
          {equipoDuenio && (
            <p className="text-sm text-slate-700">
              Sede de{' '}
              <Link to={`/equipos/${equipoDuenio._id}`} className="font-semibold text-brand-600 hover:underline">
                {equipoDuenio.nombre}
              </Link>
            </p>
          )}
          {/* Con quién la comparte el dueño (dato real). Si no hay, se infiere de los partidos. */}
          {compartida.length > 0 && (
            <div>
              <p className="mb-1 text-2xs font-semibold uppercase tracking-wide text-muted">La comparte con</p>
              <ul className="space-y-1">
                {compartida.map((c) => {
                  const ref = c.tipo === 'equipo' ? c.equipo : c.organizacion;
                  if (!ref) return null;
                  return (
                    <li key={`${c.tipo}-${ref._id}`} className="flex items-center justify-between gap-2 text-sm">
                      <Link to={c.tipo === 'equipo' ? `/equipos/${ref._id}` : `/organizaciones/${ref._id}`} className="min-w-0 truncate font-medium text-slate-800 hover:text-brand-600">
                        {ref.nombre}
                      </Link>
                      <span className="shrink-0 text-2xs text-muted">{c.usos.map((u) => ETIQUETA_USO[u] ?? u).join(' · ')}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {/* Sólo vínculos reales (dueño y compartida con). No se infieren equipos de los partidos. */}
          {!organizacion && !equipoDuenio && compartida.length === 0 && (
            <p className="text-sm text-muted">Esta sede todavía no tiene dueño ni equipos vinculados.</p>
          )}
        </div>
        {hayMapa && (
          <div className="min-h-[8rem] flex-1 overflow-hidden rounded-lg">
            <SedeMap lat={sede.coordenadas!.lat} lng={sede.coordenadas!.lng} nombre={sede.nombre} />
          </div>
        )}
      </div>
    </Panel>
  );
  const panelTv = (
    <Panel titulo="Overtime TV en esta cancha">
      <div className="flex h-full flex-col items-center justify-center gap-1 px-3 py-4 text-center">
        <span className="text-2xl" aria-hidden="true">📺</span>
        <p className="text-sm font-semibold text-slate-700">Próximamente</p>
        <p className="text-xs text-muted">Acá vas a poder ver los partidos filmados en esta sede.</p>
      </div>
    </Panel>
  );

  return (
    // Alto fijo = pantalla − header − barra inferior (medidos por Navbar) − padding del <main>.
    <div className="mx-auto flex h-[calc(100dvh-var(--alto-header,3.5rem)-var(--alto-barra-inferior,4rem)-1.5rem)] max-w-6xl flex-col gap-2.5 lg:h-[calc(100dvh-var(--alto-header,4rem)-3rem)]">
      {/* Encabezado compacto: volver, nombre, dirección y canchas en una línea (se envuelve en celular). */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
        <BackButton fallback="/sedes" label="" className="shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-black tracking-tight text-slate-900 sm:text-xl">{sede.nombre}</h1>
          {sede.direccion && <p className="truncate text-xs text-muted">{sede.direccion}</p>}
        </div>
        {sede.canchas && sede.canchas.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {sede.canchas.map((c) => (
              <span key={c} className="rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-semibold text-slate-700">{c}</span>
            ))}
          </div>
        )}
      </header>

      {/* Celular: pestañas */}
      <div role="tablist" aria-label="Secciones de la sede" className="flex shrink-0 rounded-lg bg-slate-100 p-0.5 text-sm font-semibold lg:hidden">
        {([['partidos', 'Partidos'], ['actividades', 'Actividades'], ['sede', 'Sede']] as const).map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={pestana === v}
            onClick={() => setPestana(v)}
            className={`flex-1 rounded-md py-1.5 ${pestana === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-rows-2 gap-2.5 lg:hidden">
        {pestana === 'partidos' && (<>{panelProximos}{panelUltimos}</>)}
        {pestana === 'actividades' && (<>{panelRecurrentes}{panelActividades}</>)}
        {pestana === 'sede' && (<>{panelSede}{panelTv}</>)}
      </div>

      {/* Escritorio: todo a la vista en 3×2 */}
      <div className="hidden min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-3 lg:grid">
        {panelSede}
        {panelProximos}
        {panelUltimos}
        {panelTv}
        {panelRecurrentes}
        {panelActividades}
      </div>
    </div>
  );
};

export default SedeDetalle;
