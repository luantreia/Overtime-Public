import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import PartidoCard from '../../../shared/components/PartidoCard';
import { PartidoCalendar } from '../../../shared/components/PartidoCalendar';
import { EstadisticasPartidoModal } from '../../../shared/components/EstadisticasPartidoModal';
import { EmptyState } from '../../../shared/components/EmptyState/EmptyState';
import { PartidoService, type Partido } from '../../partidos/services/partidoService';
import { fechaParaAbrir } from '../../competencias/components/organizacion/partidosOrganizacion';
import { ZonaLista } from './ZonaLista';
import { Tabs } from 'overtime-kit';

interface EquipoCalendarioTabProps {
  equipoId: string;
}

type Vista = 'proximos' | 'resultados' | 'mes';

const fechaHoraValue = (p: Partido): number => {
  const iso = p.fecha && p.hora ? `${p.fecha}T${p.hora}` : p.fecha;
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.getTime() : 0;
};

/** Programado que ya pasó y nadie cargó: no es lo próximo que juega, va al final. Mismo margen que PartidoCard. */
const vencido = (p: Partido): boolean =>
  p.estado === 'programado' && !!p.fecha && new Date(p.fecha).getTime() < Date.now() - 6 * 3600e3;

const rivalLabel = (p: Partido, equipoId: string): string => {
  const esLocal = String(p.equipoLocal?.id || (p.equipoLocal as any)?._id) === String(equipoId);
  const rival = esLocal ? p.equipoVisitante?.nombre : p.equipoLocal?.nombre;
  return esLocal ? `vs ${rival || 'Rival'}` : `@ ${rival || 'Rival'}`;
};

export const EquipoCalendarioTab: React.FC<EquipoCalendarioTabProps> = ({ equipoId }) => {
  const navigate = useNavigate();
  const [vistaElegida, setVista] = useState<Vista | null>(null);
  const [partidoStats, setPartidoStats] = useState<Partido | null>(null);

  const { data: partidos = [], isLoading, isLoadingError } = useQuery({
    queryKey: ['equipo-calendario', equipoId],
    queryFn: () => PartidoService.getAll({ equipo: equipoId }),
    enabled: !!equipoId,
  });

  const proximos = useMemo(
    () =>
      partidos
        .filter((p) => p.estado === 'programado' || p.estado === 'en_juego')
        .sort((a, b) => Number(vencido(a)) - Number(vencido(b)) || fechaHoraValue(a) - fechaHoraValue(b)),
    [partidos]
  );

  const resultados = useMemo(
    () =>
      partidos
        .filter((p) => p.estado === 'finalizado')
        .sort((a, b) => fechaHoraValue(b) - fechaHoraValue(a)),
    [partidos]
  );

  const renderPartido = (p: Partido, variante: 'proximo' | 'resultado') => (
    <PartidoCard
      key={p.id || p._id}
      partido={p}
      variante={variante}
      onClick={() => navigate(`/partidos/${p.id || p._id}`)}
      actions={
        variante === 'resultado' && p.sets && p.sets.length > 0 ? (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setPartidoStats(p);
            }}
            className="rounded-lg bg-slate-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 transition-colors"
          >
            📊 Ver estadísticas
          </button>
        ) : null
      }
    />
  );

  if (isLoading) {
    return <p className="text-sm text-slate-500">Cargando calendario…</p>;
  }

  if (isLoadingError) {
    return <EmptyState message="No se pudo cargar el calendario." />;
  }

  if (partidos.length === 0) {
    return <EmptyState message="Este equipo todavía no tiene partidos programados ni jugados." />;
  }

  // Sin nada por jugar, abre directo en los resultados.
  const vista: Vista = vistaElegida ?? (proximos.length > 0 ? 'proximos' : 'resultados');
  const lista = vista === 'proximos' ? proximos : resultados;

  return (
    <div className="flex h-full flex-col gap-2.5">
      <Tabs
        aria-label="Vista de partidos"
        variante="segmentado"
        fullWidth
        className="shrink-0 [&>button]:px-1"
        items={[
          { id: 'proximos', label: `Próximos (${proximos.length})` },
          { id: 'resultados', label: `Resultados (${resultados.length})` },
          { id: 'mes', label: 'Mes' },
        ]}
        value={vista}
        onChange={setVista}
      />

      {vista === 'mes' ? (
        // El margen derecho en celular deja libre el botón flotante, que tapaba el último domingo.
        <div className="min-h-0 flex-1 pr-12 sm:pr-0">
          <PartidoCalendar partidos={partidos} labelFn={(p) => rivalLabel(p, equipoId)} ajustado fechaInicial={fechaParaAbrir(partidos)} />
        </div>
      ) : (
        <ZonaLista key={vista} etiqueta={vista === 'proximos' ? 'Próximos partidos' : 'Resultados'}>
          {lista.length === 0 ? (
            <EmptyState message={vista === 'proximos' ? 'No hay partidos programados por el momento.' : 'Este equipo todavía no jugó partidos finalizados.'} />
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {lista.map((p) => renderPartido(p, vista === 'proximos' ? 'proximo' : 'resultado'))}
            </div>
          )}
        </ZonaLista>
      )}

      {partidoStats && (
        <EstadisticasPartidoModal
          isOpen={!!partidoStats}
          onClose={() => setPartidoStats(null)}
          partidoId={partidoStats._id || partidoStats.id || ''}
          partido={{
            _id: partidoStats._id || partidoStats.id || '',
            modoEstadisticas: (partidoStats as any).modoEstadisticas,
            modoVisualizacion: (partidoStats as any).modoVisualizacion,
          }}
        />
      )}
    </div>
  );
};
