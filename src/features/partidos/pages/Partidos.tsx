import React, { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { PartidoCalendar } from '../../../shared/components/PartidoCalendar';
import { FilterCombobox } from '../../../shared/components/FilterCombobox';
import CheckboxFilterGroup from '../../../shared/components/CheckboxFilterGroup/CheckboxFilterGroup';
import FilterBar from '../../../shared/components/FilterBar/FilterBar';
import IconToggle from '../../../shared/components/IconToggle/IconToggle';
import { useQuery } from '@tanstack/react-query';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { PartidoService, Partido } from '../services/partidoService';
import { CompetenciaService, Competencia } from '../../competencias/services/competenciaService';
import { TemporadaService, Temporada } from '../../competencias/services/temporadaService';
import { FaseService, Fase } from '../../competencias/services/faseService';
import { EquipoService, Equipo } from '../../equipos/services/equipoService';
import { TablaPosiciones } from '../../../shared/components/TablaPosiciones/TablaPosiciones';
import { motivoPorBaja } from '../../../shared/utils/partidoBaja';
import { EmptyState } from '../../../shared/components/EmptyState/EmptyState';

type Vista = 'lista' | 'calendario';

const ESTADO_OPTIONS = [
  { value: 'programado', label: 'Programado' },
  { value: 'en_juego', label: 'En Juego' },
  { value: 'finalizado', label: 'Finalizado' },
  { value: 'suspendido', label: 'Suspendido' },
  { value: 'cancelado', label: 'Cancelado' },
];

const ETIQUETA_ESTADO: Record<string, string> = { suspendido: 'Susp.', cancelado: 'Canc.' };

const FilaPartido = ({ p }: { p: Partido }) => {
  const id = p._id || p.id;
  const porBaja = motivoPorBaja(p);
  const conMarcador = p.estado === 'en_juego' || p.estado === 'finalizado';
  const gana = (a?: number, b?: number) => p.estado === 'finalizado' && (a ?? 0) > (b ?? 0);
  const fecha = p.fecha && p.fechaConfirmada !== false ? new Date(p.fecha) : null;
  const filas = [
    { eq: p.equipoLocal, pts: p.marcadorLocal, gano: gana(p.marcadorLocal, p.marcadorVisitante) },
    { eq: p.equipoVisitante, pts: p.marcadorVisitante, gano: gana(p.marcadorVisitante, p.marcadorLocal) },
  ];
  return (
    <li className="min-w-0">
      <Link
        to={`/partidos/${id}`}
        className={`flex h-full min-w-0 flex-col gap-1.5 rounded-xl border bg-white p-2.5 shadow-sm transition hover:border-brand-300 hover:shadow ${p.estado === 'en_juego' ? 'border-red-200' : 'border-slate-200'}`}
      >
        <span className="flex h-5 items-center gap-1 leading-tight">
          {p.estado === 'en_juego' ? (
            <span className="rounded bg-red-600 px-1.5 py-0.5 text-2xs font-black uppercase text-white">Vivo</span>
          ) : porBaja || ETIQUETA_ESTADO[p.estado || ''] ? (
            <span className="text-2xs font-bold uppercase text-muted">{porBaja?.etiqueta ?? ETIQUETA_ESTADO[p.estado || '']}</span>
          ) : fecha ? (
            <>
              <span className="text-2xs font-semibold uppercase text-muted">{fecha.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}</span>
              {p.estado !== 'finalizado' && (
                <span className="text-2xs font-bold tabular-nums text-slate-700">· {p.hora || fecha.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</span>
              )}
            </>
          ) : (
            <span className="text-2xs text-muted">A confirmar</span>
          )}
        </span>
        <span className="min-w-0 flex-1 space-y-0.5">
          {filas.map(({ eq, pts, gano }, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {eq?.escudo ? (
                <img src={eq.escudo} alt="" className="h-5 w-5 flex-shrink-0 rounded-full object-cover" loading="lazy" />
              ) : (
                <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-slate-100 text-2xs font-black text-slate-600" aria-hidden="true">
                  {(eq?.nombre || '?').charAt(0).toUpperCase()}
                </span>
              )}
              <span className={`min-w-0 flex-1 truncate text-sm ${gano ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}`}>{eq?.nombre || 'A definir'}</span>
              {conMarcador && <span className={`text-sm tabular-nums ${gano ? 'font-black text-slate-900' : 'font-semibold text-slate-600'}`}>{pts ?? 0}</span>}
            </span>
          ))}
        </span>
        {/* Mismo renglón: la grilla calcula cuántas entran con todas las tarjetas del mismo alto. */}
        {(porBaja || p.competencia?.nombre) && <span className="block truncate border-t border-slate-100 pt-1 text-2xs text-muted">{porBaja?.detalle ?? p.competencia?.nombre}</span>}
      </Link>
    </li>
  );
};

const Partidos: React.FC = () => {
  usePageTitle('Partidos', { description: 'Partidos de dodgeball: próximos encuentros, resultados en vivo y marcadores finales de ligas y torneos.' });
  const [vista, setVista] = useState<Vista>('lista');
  // Filtros
  const [organizacionId, setOrganizacionId] = useState('');
  const [competenciaId, setCompetenciaId] = useState('');
  const [temporadaId, setTemporadaId] = useState('');
  const [faseId, setFaseId] = useState('');
  const [equipoId, setEquipoId] = useState('');
  const [estados, setEstados] = useState<string[]>([]);
  // Por defecto se ocultan los partidos poco confiables (programados vencidos, 0-0 sin sets,
  // en_juego que nadie cerró): ver `confiables` en GET /partidos.
  const [verTodos, setVerTodos] = useState(false);
  // Fecha a confirmar (fixture sin día definido): nunca se mezclan con el resto, ni con "Ver todos";
  // sólo se ven pidiéndolos con el filtro.
  const [soloAConfirmar, setSoloAConfirmar] = useState(false);
  const confiables = verTodos || soloAConfirmar ? undefined : 'true';
  const fechaAConfirmar = soloAConfirmar ? 'solo' : 'excluir';
  const [showFilters, setShowFilters] = useState(false);

  // Listas para selects
  const [competencias, setCompetencias] = useState<Competencia[]>([]);
  const [temporadas, setTemporadas] = useState<Temporada[]>([]);
  const [fases, setFases] = useState<Fase[]>([]);
  const [equipos, setEquipos] = useState<Equipo[]>([]);

  // Cargar competencias y equipos al inicio
  useEffect(() => {
    CompetenciaService.getAll().then(setCompetencias).catch(console.error);
    EquipoService.getAll().then(setEquipos).catch(console.error);
  }, []);

  // Cargar temporadas cuando cambia competencia
  useEffect(() => {
    if (!competenciaId) {
      setTemporadas([]);
      setTemporadaId('');
      return;
    }
    TemporadaService.getByCompetencia(competenciaId).then(setTemporadas).catch(console.error);
  }, [competenciaId]);

  // Cargar fases cuando cambia temporada
  useEffect(() => {
    if (!temporadaId) {
      setFases([]);
      setFaseId('');
      return;
    }
    FaseService.getByTemporada(temporadaId).then(setFases).catch(console.error);
  }, [temporadaId]);

  // Competencias que pertenecen a la organización elegida (la organización no es un campo directo
  // del partido, así que se traduce a "cualquiera de estas competencias" para el backend)
  const organizacionCompetenciaIds = useMemo(() => {
    if (!organizacionId) return [];
    return competencias
      .filter((c) => (c.organizacion?._id || c.organizacion?.id) === organizacionId)
      .map((c) => c.id || c._id)
      .filter((id): id is string => Boolean(id));
  }, [competencias, organizacionId]);

  const [page, setPage] = useState(1);
  // La página trae exactamente las tarjetas que entran en pantalla (columnas × filas visibles), sin scroll.
  const gridRef = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(8);
  // Alto de tarjeta ya medido en la primera página, y con cuántas columnas. Tiene que sobrevivir a la
  // carga y no achicarse nunca: si cada estado calcula con un alto distinto, la cantidad va y viene
  // entre dos valores ya cacheados sin parar y React corta la página («Algo salió mal»).
  const medida = useRef({ cols: 0, alto: 0 });
  useLayoutEffect(() => {
    const calcular = () => {
      const el = gridRef.current;
      if (!el) return;
      const w = window.innerWidth;
      const cols = w >= 1280 ? 5 : w >= 1024 ? 4 : w >= 640 ? 3 : 2;
      if (medida.current.cols !== cols) medida.current = { cols, alto: 0 };
      const medido = page === 1 ? (el.querySelector('li') as HTMLElement | null)?.offsetHeight ?? 0 : 0;
      medida.current.alto = Math.max(medida.current.alto, medido);
      const card = medida.current.alto || 112;
      const GAP = 8;
      // Debajo del grid: paginación (~44px) + padding inferior real del <main> (= barra inferior medida, o pb-6 en lg).
      const main = el.closest('main');
      const padMain = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
      const abajo = 48 + padMain; // paginación: mt-2 + botón py-2 (~46px)
      const disponible = window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - abajo;
      const filas = Math.max(1, Math.floor((disponible + GAP) / (card + GAP)));
      setLimit((prev) => (prev === cols * filas ? prev : cols * filas));
    };
    calcular();
    window.addEventListener('resize', calcular);
    return () => window.removeEventListener('resize', calcular);
  });
  useEffect(() => { setPage(1); }, [limit]);
  const fetchPartidosPaginated = useCallback(() => {
    return PartidoService.getPaginated({ page, limit, filters: {
      competencia: competenciaId || (organizacionCompetenciaIds.length ? organizacionCompetenciaIds : undefined),
      temporada: temporadaId || undefined,
      fase: faseId || undefined,
      equipo: equipoId || undefined,
      estado: estados.length ? estados : undefined,
      confiables,
      fechaAConfirmar,
    }});
  }, [page, limit, competenciaId, organizacionCompetenciaIds, temporadaId, faseId, equipoId, estados, confiables, fechaAConfirmar]);

  const { data: paged, isLoading: loading, error: partidosQueryError, refetch } = useQuery<{ items: Partido[]; page: number; limit: number; total: number } | Partido[]>({
    queryKey: ['partidos-list', page, limit, competenciaId, organizacionId, temporadaId, faseId, equipoId, estados, confiables, fechaAConfirmar],
    queryFn: fetchPartidosPaginated,
  });
  const error = partidosQueryError instanceof Error ? partidosQueryError.message : partidosQueryError ? String(partidosQueryError) : null;
  const partidos = useMemo(() => {
    if (!paged) return [];
    let items: Partido[] = [];
    if (Array.isArray(paged)) {
      const start = (page - 1) * limit;
      items = paged.slice(start, start + limit);
    } else {
      items = paged.items ?? [];
    }
    
    return items;
  }, [paged, page, limit]);
  const total = useMemo(() => {
    if (!paged) return 0;
    if (Array.isArray(paged)) return paged.length;
    return paged.total ?? partidos.length;
  }, [paged, partidos.length]);
  const totalPages = useMemo(() => (limit > 0 ? Math.max(1, Math.ceil(total / limit)) : 1), [total, limit]);

  const { data: partidosCalendario = [], isLoading: loadingCalendario } = useQuery({
    queryKey: ['partidos-calendario', competenciaId, organizacionId, temporadaId, faseId, equipoId, estados, confiables, fechaAConfirmar],
    queryFn: () => PartidoService.getAll({
      competencia: competenciaId || (organizacionCompetenciaIds.length ? organizacionCompetenciaIds : undefined),
      temporada: temporadaId || undefined,
      fase: faseId || undefined,
      equipo: equipoId || undefined,
      estado: estados.length ? estados : undefined,
      confiables,
      fechaAConfirmar,
    }),
    enabled: vista === 'calendario',
  });

  const equipoItems = useMemo(
    () => equipos.map((e) => ({ id: e.id || e._id || '', label: e.nombre })),
    [equipos]
  );
  const organizacionItems = useMemo(() => {
    const map = new Map<string, string>();
    competencias.forEach((c) => {
      const id = c.organizacion?._id || c.organizacion?.id;
      if (id && c.organizacion?.nombre) map.set(id, c.organizacion.nombre);
    });
    return Array.from(map.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [competencias]);
  const competenciaItems = useMemo(() => {
    const items = organizacionId
      ? competencias.filter((c) => (c.organizacion?._id || c.organizacion?.id) === organizacionId)
      : competencias;
    return items.map((c) => ({ id: c.id || c._id || '', label: c.nombre }));
  }, [competencias, organizacionId]);

  const limpiarFiltros = () => {
    setOrganizacionId('');
    setCompetenciaId('');
    setEquipoId('');
    setEstados([]);
    setSoloAConfirmar(false);
    setSoloAConfirmar(false);
    setPage(1);
  };

  const chips = useMemo(() => {
    const items: { key: string; label: string; onRemove: () => void }[] = [];
    if (equipoId) {
      const nombre = equipos.find((e) => (e.id || e._id) === equipoId)?.nombre;
      items.push({ key: 'equipo', label: `Equipo: ${nombre || equipoId}`, onRemove: () => setEquipoId('') });
    }
    if (organizacionId) {
      const nombre = organizacionItems.find((o) => o.id === organizacionId)?.label;
      items.push({ key: 'organizacion', label: `Organización: ${nombre || organizacionId}`, onRemove: () => setOrganizacionId('') });
    }
    if (competenciaId) {
      const nombre = competencias.find((c) => (c.id || c._id) === competenciaId)?.nombre;
      items.push({ key: 'competencia', label: `Competencia: ${nombre || competenciaId}`, onRemove: () => setCompetenciaId('') });
    }
    if (temporadaId) {
      const nombre = temporadas.find((t) => t._id === temporadaId)?.nombre;
      items.push({ key: 'temporada', label: `Temporada: ${nombre || temporadaId}`, onRemove: () => setTemporadaId('') });
    }
    if (faseId) {
      const nombre = fases.find((f) => f._id === faseId)?.nombre;
      items.push({ key: 'fase', label: `Fase: ${nombre || faseId}`, onRemove: () => setFaseId('') });
    }
    estados.forEach((val) => {
      const label = ESTADO_OPTIONS.find((o) => o.value === val)?.label || val;
      items.push({ key: `estado-${val}`, label, onRemove: () => setEstados((prev) => prev.filter((v) => v !== val)) });
    });
    if (soloAConfirmar) {
      items.push({ key: 'a-confirmar', label: 'Fecha a confirmar', onRemove: () => setSoloAConfirmar(false) });
    }
    return items;
  }, [equipoId, organizacionId, competenciaId, temporadaId, faseId, estados, soloAConfirmar, equipos, organizacionItems, competencias, temporadas, fases]);

  return (
    <div className="bg-slate-50 pt-1 sm:pt-3">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Filtros */}
        <FilterBar
          searchSlot={
            <FilterCombobox
              compact
              items={equipoItems}
              value={equipoId}
              onChange={setEquipoId}
              label="Equipo"
              placeholder="Buscar por equipo..."
            />
          }
          viewToggle={
            <IconToggle
              options={[
                { value: 'lista', icon: '📋', label: 'Lista' },
                { value: 'calendario', icon: '📅', label: 'Calendario' },
              ]}
              value={vista}
              onChange={(v) => setVista(v as Vista)}
            />
          }
          showFilters={showFilters}
          onToggleFilters={() => setShowFilters(v => !v)}
          activeFiltersCount={chips.length}
          chips={chips}
        >
          <div className="space-y-4">
              <CheckboxFilterGroup
                label="Estado"
                mode="multiple"
                options={ESTADO_OPTIONS}
                selected={estados}
                onChange={setEstados}
              />

              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={soloAConfirmar}
                  onChange={(e) => { setSoloAConfirmar(e.target.checked); setPage(1); }}
                  className="mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span>
                  <span className="font-medium">Sólo fecha a confirmar</span>
                  <span className="block text-xs text-muted">Partidos del fixture que todavía no tienen día definido.</span>
                </span>
              </label>

              <FilterCombobox
                items={organizacionItems}
                value={organizacionId}
                onChange={(id) => {
                  setOrganizacionId(id);
                  setCompetenciaId('');
                }}
                label="Organización"
                placeholder="Buscar organización..."
              />

              <FilterCombobox
                items={competenciaItems}
                value={competenciaId}
                onChange={setCompetenciaId}
                label="Competencia"
                placeholder="Buscar competencia..."
              />

              {competenciaId && (
                <div>
                  <label htmlFor="partidos-temporada" className="block text-sm font-medium text-slate-700 mb-1">Temporada</label>
                  <select id="partidos-temporada"
                    value={temporadaId}
                    onChange={(e) => setTemporadaId(e.target.value)}
                    className="w-full rounded-lg border-slate-300 shadow-sm focus:border-brand-500 focus:ring-brand-500 sm:text-sm p-2 border"
                  >
                    <option value="">Todas las temporadas</option>
                    {temporadas.map((t) => (
                      <option key={t._id || Math.random()} value={t._id}>{t.nombre}</option>
                    ))}
                  </select>
                </div>
              )}

              {temporadaId && (
                <div>
                  <label htmlFor="partidos-fase" className="block text-sm font-medium text-slate-700 mb-1">Fase</label>
                  <select id="partidos-fase"
                    value={faseId}
                    onChange={(e) => setFaseId(e.target.value)}
                    className="w-full rounded-lg border-slate-300 shadow-sm focus:border-brand-500 focus:ring-brand-500 sm:text-sm p-2 border"
                  >
                    <option value="">Todas las fases</option>
                    {fases.map((f) => (
                      <option key={f._id || Math.random()} value={f._id}>{f.nombre}</option>
                    ))}
                  </select>
                </div>
              )}

              {chips.length > 0 && (
                <button
                  type="button"
                  onClick={limpiarFiltros}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Limpiar filtros
                </button>
              )}
          </div>
        </FilterBar>

        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
          <span>
            {soloAConfirmar
              ? 'Mostrando sólo partidos con fecha a confirmar.'
              : verTodos
                ? 'Mostrando todos los partidos, incluidos los que no tienen resultado (sin los de fecha a confirmar).'
                : 'Mostrando partidos con resultado y próximos.'}
          </span>
          <button
            type="button"
            aria-pressed={verTodos}
            onClick={() => { setVerTodos((v) => !v); setPage(1); }}
            className="font-semibold text-brand-600 hover:text-brand-700"
          >
            {verTodos ? 'Ocultar sin resultado' : 'Ver todos'}
          </button>
        </div>

        {/* Tabla de Posiciones (si hay fase seleccionada) */}
        {faseId && (
          <div className="mb-8">
            <h2 className="mb-4 text-xl font-semibold text-slate-900">Tabla de Posiciones</h2>
            <div className="rounded-xl bg-white p-4 shadow-sm border border-slate-200 overflow-x-auto">
              <TablaPosiciones faseId={faseId} />
            </div>
          </div>
        )}

        {vista === 'calendario' ? (
          loadingCalendario ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <div className="mb-4 h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600 mx-auto"></div>
                <p className="text-slate-600">Cargando partidos...</p>
              </div>
            </div>
          ) : (
            <PartidoCalendar partidos={partidosCalendario} />
          )
        ) : (
          <div ref={gridRef}>
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <div className="mb-4 h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600 mx-auto"></div>
                  <p className="text-slate-600">Cargando partidos...</p>
                </div>
              </div>
            ) : error && !paged ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <p className="text-red-600 mb-4">Error al cargar partidos: {error}</p>
                  <button
                    onClick={() => void refetch()}
                    className="rounded-lg bg-slate-600 px-4 py-2 text-white hover:bg-slate-700"
                  >
                    Reintentar
                  </button>
                </div>
              </div>
            ) : partidos && partidos.length > 0 ? (
              // Grid de tarjetas chicas: 2 columnas en móvil para ver muchos partidos de un vistazo.
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {partidos.map((partido) => (
                  <FilaPartido key={partido._id || partido.id} p={partido} />
                ))}
              </ul>
            ) : (
              <EmptyState icon="🏐" message="No hay partidos disponibles con estos filtros" />
            )}

            {totalPages > 1 && (
              // Mismo ancho que el grid: botones iguales en los extremos y la página al centro, para equilibrar el peso.
              <nav aria-label="Paginación" className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="rounded-lg border border-slate-300 bg-white py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-40"
                >
                  ← Anterior
                </button>
                <span className="px-2 text-sm font-semibold tabular-nums text-muted">{page} / {totalPages}</span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-40"
                >
                  Siguiente →
                </button>
              </nav>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Partidos;
