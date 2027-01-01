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
  /** Plantilla de la que nació esta instancia (si es de una recurrente). */
  origenRecurrente?: string | null;
  /** Generada en el front a partir de una recurrente (todavía sin instancia real). */
  recurrente?: boolean;
};
type ActividadRecurrente = {
  _id: string;
  nombre: string;
  tipo: string;
  diaSemana: number | string;
  horaInicio: string;
  horaFin: string;
  abiertoA?: 'cualquiera' | 'inscriptos' | 'solo_competencia';
  visibilidadPublica?: boolean;
  /** `YYYY-MM-DD`. Sólo en los entrenamientos abiertos de un equipo. */
  desde?: string | null;
  hasta?: string | null;
  /** Días en que no va el horario de siempre. */
  excepciones?: string[];
};

const ETIQUETA_TIPO: Record<string, string> = { lod: 'Ranked', recreativo: 'Recreativo', jornada: 'Jornada', evento: 'Evento', taller: 'Taller', entrenamiento: 'Entrenamiento' };

const fechaHoraValue = (p: Partido): number => {
  const iso = p.fecha && p.hora ? `${p.fecha}T${p.hora}` : p.fecha;
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.getTime() : 0;
};
const fechaCorta = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
const horaDe = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '');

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

// ── Calendario semanal (actividades recurrentes) ────────────────────────────
const SEMANA = [
  { k: 'lunes', c: 'Lun' },
  { k: 'martes', c: 'Mar' },
  { k: 'miercoles', c: 'Mié' },
  { k: 'jueves', c: 'Jue' },
  { k: 'viernes', c: 'Vie' },
  { k: 'sabado', c: 'Sáb' },
  { k: 'domingo', c: 'Dom' },
];
// diaSemana viene como 'lunes'…'domingo' (backend); se acepta también 0–6 (0 = domingo) por las dudas.
const claveDia = (d: number | string) => (typeof d === 'number' ? ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][d] : String(d).toLowerCase());

const CalendarioSemanal = ({ items }: { items: ActividadRecurrente[] }) => {
  // Hoy resaltado: getDay() 0 = domingo → índice en SEMANA (lunes primero).
  const hoy = (new Date().getDay() + 6) % 7;
  return (
    <div className="grid h-full min-h-[10rem] grid-cols-7 gap-1">
      {SEMANA.map((d, i) => {
        const delDia = items.filter((r) => claveDia(r.diaSemana) === d.k).sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
        return (
          <div key={d.k} className={`flex min-w-0 flex-col rounded-lg ${i === hoy ? 'bg-brand-50 ring-1 ring-brand-200' : 'bg-slate-50'}`}>
            <p className={`py-1 text-center text-2xs font-bold uppercase ${i === hoy ? 'text-brand-700' : 'text-muted'}`}>{d.c}</p>
            <ul className="flex-1 space-y-1 p-0.5">
              {delDia.map((r) => (
                <li
                  key={r._id}
                  title={`${r.nombre} · ${r.horaInicio}–${r.horaFin}`}
                  className={`rounded px-1 py-0.5 text-2xs leading-tight ${ETIQUETA_TIPO[r.tipo] === 'Ranked' ? 'bg-violet-100 text-violet-900' : 'bg-white text-slate-800 ring-1 ring-slate-200'}`}
                >
                  <span className="block font-bold tabular-nums">{r.horaInicio}</span>
                  <span className="block truncate">{r.nombre}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
};

// ── Calendario mensual (actividades y eventos) ──────────────────────────────
const claveFecha = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const CalendarioMensual = ({
  mes,
  onMes,
  items,
  cargando,
  error,
}: {
  mes: Date;
  onMes: (d: Date) => void;
  items: Actividad[];
  cargando: boolean;
  error: boolean;
}) => {
  const hoy = new Date();
  const [elegido, setElegido] = useState<string | null>(null);
  const porDia = useMemo(() => {
    const m = new Map<string, Actividad[]>();
    for (const a of items) {
      const k = claveFecha(new Date(a.fechaInicio));
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return m;
  }, [items]);

  // Grilla de lunes a domingo, con los días del mes anterior/siguiente para completar semanas.
  const primero = new Date(mes.getFullYear(), mes.getMonth(), 1);
  const offset = (primero.getDay() + 6) % 7;
  const diasMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
  const celdas = Array.from({ length: Math.ceil((offset + diasMes) / 7) * 7 }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), i - offset + 1));

  // Día a listar: el elegido, o hoy si es este mes, o el primero con actividades.
  const claveLista =
    elegido ?? (hoy.getMonth() === mes.getMonth() && hoy.getFullYear() === mes.getFullYear() ? claveFecha(hoy) : [...porDia.keys()][0] ?? null);
  const lista = claveLista ? porDia.get(claveLista) ?? [] : [];
  const cambiarMes = (n: number) => {
    setElegido(null);
    onMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1));
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => cambiarMes(-1)} className="rounded px-2 py-0.5 text-sm text-slate-600 hover:bg-slate-100" aria-label="Mes anterior">‹</button>
        <p className="text-xs font-bold capitalize text-slate-800">{mes.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}</p>
        <button type="button" onClick={() => cambiarMes(1)} className="rounded px-2 py-0.5 text-sm text-slate-600 hover:bg-slate-100" aria-label="Mes siguiente">›</button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {SEMANA.map((d) => (
          <span key={d.k} className="text-2xs font-semibold uppercase text-muted">{d.c.charAt(0)}</span>
        ))}
        {celdas.map((d) => {
          const k = claveFecha(d);
          const delMes = d.getMonth() === mes.getMonth();
          const acts = porDia.get(k) ?? [];
          const hayEvento = acts.some((a) => a.tipo === 'evento');
          const esHoy = k === claveFecha(hoy);
          const activo = k === claveLista;
          return (
            <button
              key={k}
              type="button"
              disabled={!delMes}
              onClick={() => setElegido(k)}
              aria-label={`${d.getDate()}${acts.length ? `, ${acts.length} actividad${acts.length > 1 ? 'es' : ''}` : ''}`}
              aria-pressed={activo}
              className={`relative flex h-7 items-center justify-center rounded text-xs tabular-nums transition ${
                !delMes ? 'text-slate-300' : activo ? 'bg-slate-900 font-bold text-white' : esHoy ? 'font-bold text-brand-700 ring-1 ring-brand-300' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {d.getDate()}
              {delMes && acts.length > 0 && (
                <span className={`absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${hayEvento ? 'bg-amber-500' : activo ? 'bg-white' : 'bg-brand-500'}`} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-slate-100 pt-1">
        {cargando ? (
          <Vacio texto="Cargando…" />
        ) : error ? (
          <Vacio texto="No pudimos cargar las actividades. Probá de nuevo en un rato." />
        ) : lista.length === 0 ? (
          <Vacio texto={items.length === 0 ? 'No hay actividades este mes.' : 'Nada ese día.'} />
        ) : (
          <ul className="space-y-1">
            {lista.map((a) => (
              <li key={a._id} className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm">
                <span className="w-10 shrink-0 text-2xs tabular-nums text-muted">{horaDe(a.fechaInicio)}</span>
                <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
                  {a.nombre}
                  {(a.recurrente || a.origenRecurrente) && <span className="ml-1 text-2xs font-normal text-muted" title="Se repite todas las semanas">↻ semanal</span>}
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold ${a.tipo === 'evento' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                  {ETIQUETA_TIPO[a.tipo] ?? a.tipo}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

// ── Página ──────────────────────────────────────────────────────────────────
const SedeDetalle: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [pestana, setPestana] = useState<'partidos' | 'actividades' | 'sede'>('partidos');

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

  // Actividades del mes que muestra el calendario mensual (se pide un mes a la vez).
  const [mes, setMes] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const actividadesQ = useQuery({
    queryKey: ['actividades-sede', id, mes.getFullYear(), mes.getMonth()],
    queryFn: () => {
      const desde = new Date(mes.getFullYear(), mes.getMonth(), 1).toISOString();
      const hasta = new Date(mes.getFullYear(), mes.getMonth() + 1, 1).toISOString();
      return fetchWithAuth<Actividad[]>(`/actividades/publicas?sede=${id}&desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`);
    },
    placeholderData: (prev) => prev,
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
  const recurrentes = publicas(recurrentesQ.data);
  /**
   * El calendario mensual suma las recurrentes: cada plantilla se repite en su día de la semana a
   * lo largo del mes. Si esa fecha ya tiene la instancia real (Actividad con origenRecurrente =
   * plantilla), se muestra la real y no se duplica.
   */
  const actividadesDelMes = useMemo(() => {
    const reales = new Set(actividades.filter((a) => a.origenRecurrente).map((a) => `${a.origenRecurrente}|${new Date(a.fechaInicio).toDateString()}`));
    const dias = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    const virtuales: Actividad[] = [];
    for (let d = 1; d <= dias; d++) {
      const fecha = new Date(mes.getFullYear(), mes.getMonth(), d);
      const clave = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][fecha.getDay()];
      for (const r of recurrentes) {
        if (claveDia(r.diaSemana) !== clave || reales.has(`${r._id}|${fecha.toDateString()}`)) continue;
        const dia = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        if ((r.desde && dia < r.desde) || (r.hasta && dia > r.hasta) || r.excepciones?.includes(dia)) continue;
        const [h, m] = r.horaInicio.split(':').map(Number);
        fecha.setHours(h || 0, m || 0, 0, 0);
        virtuales.push({
          _id: `${r._id}-${d}`,
          nombre: r.nombre,
          tipo: r.tipo as Actividad['tipo'],
          fechaInicio: fecha.toISOString(),
          fechaFin: fecha.toISOString(),
          recurrente: true,
        });
      }
    }
    return [...actividades, ...virtuales].sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio));
  }, [actividades, recurrentes, mes]);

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
        <CalendarioSemanal items={recurrentes} />
      )}
    </Panel>
  );
  const panelActividades = (
    <Panel
      titulo="Actividades y eventos"
      extra={
        <span className="flex items-center gap-2 text-2xs text-muted">
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-brand-500" aria-hidden="true" />Actividad</span>
          <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />Evento</span>
        </span>
      }
    >
      <CalendarioMensual mes={mes} onMes={setMes} items={actividadesDelMes} cargando={actividadesQ.isLoading} error={sinSesion(actividadesQ)} />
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
            <SedeMap lat={sede.coordenadas!.lat} lng={sede.coordenadas!.lng} nombre={sede.nombre} sede={sede} />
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
        {recurrentes.some((r) => r.abiertoA !== 'solo_competencia') && (
          <Link to={`/quiero-jugar?sede=${id}`} className="inline-flex min-h-[40px] shrink-0 items-center rounded-lg bg-brand-600 px-3 text-sm font-bold text-white hover:bg-brand-700">
            Quiero jugar acá
          </Link>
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
