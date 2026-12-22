import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { FilterBar } from '../../../shared/components';
import { EmptyState } from '../../../shared/components';
import { CompetenciaService, type Competencia } from '../services/competenciaService';
import { mapEstadoVariante, type CompetenciaEstadoVariante } from '../../../shared/utils/competenciaEstado';

const ESTADO_FILTROS: { value: CompetenciaEstadoVariante | ''; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'en_curso', label: 'En curso' },
  { value: 'proximamente', label: 'Próximas' },
  { value: 'finalizada', label: 'Finalizadas' },
  { value: 'cancelada', label: 'Canceladas' },
];

// Orden dentro de cada organización: lo que se está jugando primero.
const ORDEN_ESTADO: Record<string, number> = { en_curso: 0, proximamente: 1, finalizada: 2, cancelada: 3 };

type Grupo = { id: string; nombre: string; logo?: string; competencias: Competencia[] };

const FilaCompetencia = ({ c }: { c: Competencia }) => {
  const img: string | undefined = c.foto || c.imagen;
  const variante = mapEstadoVariante(c.estado);
  const estado = ESTADO_FILTROS.find((e) => e.value === variante)?.label;
  const detalle = [c.modalidad, c.categoria].filter(Boolean).join(' · ');
  return (
    <li className="min-w-0">
      <Link to={`/competencias/${c.id}`} className="flex min-w-0 items-center gap-2.5 px-3 py-2 transition hover:bg-slate-50">
        {img ? (
          <img src={img} alt="" className="h-8 w-8 flex-shrink-0 rounded-lg object-cover" loading="lazy" />
        ) : (
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-brand-50 text-2xs font-black text-brand-700" aria-hidden="true">
            {(c.nombre || '?').slice(0, 2).toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-900">{c.nombre}</span>
          {detalle && <span className="block truncate text-2xs capitalize text-muted">{detalle}</span>}
        </span>
        {estado && (
          <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold ${variante === 'en_curso' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
            {estado}
          </span>
        )}
      </Link>
    </li>
  );
};

const Competencias: React.FC = () => {
  usePageTitle('Competencias', { description: 'Ligas y torneos de dodgeball: fixture, resultados, tablas de posiciones y estadísticas de cada competencia.' });
  const [busqueda, setBusqueda] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<CompetenciaEstadoVariante | ''>('');
  const [showFilters, setShowFilters] = useState(false);
  const activeFiltersCount = estadoFiltro ? 1 : 0;

  const chips = useMemo(() => {
    if (!estadoFiltro) return [];
    const label = ESTADO_FILTROS.find((e) => e.value === estadoFiltro)?.label || estadoFiltro;
    return [{ key: 'estado', label: `Estado: ${label}`, onRemove: () => setEstadoFiltro('') }];
  }, [estadoFiltro]);

  const { data: competencias = [], isLoading, error, refetch } = useQuery({
    queryKey: ['competencias'],
    queryFn: () => CompetenciaService.getAll(),
  });

  // Agrupa por organización; la búsqueda matchea nombre de competencia u organización.
  const grupos = useMemo<Grupo[]>(() => {
    const q = busqueda.trim().toLowerCase();
    const map = new Map<string, Grupo>();
    for (const c of competencias as Competencia[]) {
      if (estadoFiltro && mapEstadoVariante(c.estado) !== estadoFiltro) continue;
      const org = c.organizacion;
      if (q && !c.nombre.toLowerCase().includes(q) && !(org?.nombre || '').toLowerCase().includes(q)) continue;
      const id = org?._id || org?.id || 'sin-org';
      if (!map.has(id)) map.set(id, { id, nombre: org?.nombre || 'Sin organización', logo: org?.logo, competencias: [] });
      map.get(id)!.competencias.push(c);
    }
    const lista = [...map.values()];
    for (const g of lista) {
      g.competencias.sort((a, b) => (ORDEN_ESTADO[mapEstadoVariante(a.estado)] ?? 9) - (ORDEN_ESTADO[mapEstadoVariante(b.estado)] ?? 9));
    }
    return lista.sort((a, b) => b.competencias.length - a.competencias.length);
  }, [competencias, estadoFiltro, busqueda]);

  if (isLoading) {
    return (
      <div className="flex min-h-[50dvh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600"></div>
          <p className="text-slate-600">Cargando competencias...</p>
        </div>
      </div>
    );
  }

  if (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    return (
      <div className="flex min-h-[50dvh] items-center justify-center">
        <div className="text-center">
          <p className="mb-4 text-red-600">Error al cargar competencias: {errorMsg}</p>
          <button onClick={() => refetch()} className="rounded-lg bg-brand-600 px-4 py-2 text-white hover:bg-brand-700">
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-50 pt-1 sm:pt-3">
      <div className="mx-auto max-w-7xl sm:px-2 lg:px-4">
        <FilterBar
          searchValue={busqueda}
          onSearchChange={setBusqueda}
          searchPlaceholder="Buscar competencia u organización..."
          showFilters={showFilters}
          onToggleFilters={() => setShowFilters((v) => !v)}
          activeFiltersCount={activeFiltersCount}
          chips={chips}
        >
          <p className="mb-2 text-xs font-medium text-muted">Estado</p>
          <div className="flex flex-wrap gap-2">
            {ESTADO_FILTROS.map(({ value, label }) => (
              <button
                key={label}
                onClick={() => setEstadoFiltro(value)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  estadoFiltro === value ? 'bg-brand-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </FilterBar>

        {grupos.length === 0 ? (
          <EmptyState icon="🏆" message="No hay competencias que coincidan con la búsqueda." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {grupos.map((g) => (
              <section key={g.id} aria-labelledby={`org-${g.id}`} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <header className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2">
                  {g.logo && <img src={g.logo} alt="" className="h-6 w-6 flex-shrink-0 rounded-full object-cover" loading="lazy" />}
                  <h2 id={`org-${g.id}`} className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">
                    {g.id !== 'sin-org' ? (
                      <Link to={`/organizaciones/${g.id}`} className="hover:text-brand-600">{g.nombre}</Link>
                    ) : g.nombre}
                  </h2>
                  <span className="flex-shrink-0 text-2xs font-semibold text-muted">{g.competencias.length}</span>
                </header>
                <ul className="divide-y divide-slate-100">
                  {g.competencias.map((c) => <FilaCompetencia key={c.id} c={c} />)}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Competencias;
