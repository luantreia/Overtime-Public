import React, { useMemo, useState } from 'react';
import { type Temporada } from '../services/temporadaService';
import { type Fase } from '../services/faseService';
import { type Partido, type PartidoEstado } from '../../partidos/services/partidoService';
import { TablaPosiciones } from '../../../shared/components/TablaPosiciones/TablaPosiciones';
import { ArbolLlave, BracketMovil, MarcoEpico } from '../../../shared/components/Bracket/Bracket';
import { esDobleEliminacion } from '../../../shared/components/Bracket/derivarRondas';
import PartidoCard from '../../../shared/components/PartidoCard/PartidoCard';
import { EquipoCompetenciaModal } from './EquipoCompetenciaModal';

// Ver nota en CompetenciaPartidosTab: los valores deben ser estados reales del backend.
type EstadoFiltro = '' | PartidoEstado;

interface CompetenciaResultadosTabProps {
  competenciaId: string;
  temporadas: Temporada[];
  selectedTemporada: string;
  onTemporadaChange: (id: string) => void;
  fases: Fase[];
  selectedFase: string;
  onFaseChange: (id: string) => void;
  loading: boolean;
  faseDetails: Fase | null;
  fasePartidos: Partido[];
  onPartidoClick: (id: string) => void;
}

const ESTADO_LABELS: Record<EstadoFiltro, string> = {
  '': 'Todos',
  programado: 'Próximos',
  en_juego: 'En curso',
  finalizado: 'Finalizados',
  suspendido: 'Suspendidos',
  cancelado: 'Cancelados',
};

export const CompetenciaResultadosTab: React.FC<CompetenciaResultadosTabProps> = ({
  competenciaId,
  temporadas,
  selectedTemporada,
  onTemporadaChange,
  fases,
  selectedFase,
  onFaseChange,
  loading,
  faseDetails,
  fasePartidos,
  onPartidoClick,
}) => {
  const [selectedEstado, setSelectedEstado] = useState<EstadoFiltro>('');
  const [vistaLlave, setVistaLlave] = useState<'arbol' | 'rondas'>('arbol');
  const [selectedTeam, setSelectedTeam] = useState<{ _id: string; nombre: string; escudo?: string } | null>(null);

  const noTemporadas = temporadas.length === 0;

  // Only used when faseDetails is a plain-partidos view (not grupo/liga/playoff)
  const filteredPartidos = useMemo(() => {
    if (!selectedEstado) return fasePartidos;
    return fasePartidos.filter(p => p.estado === selectedEstado);
  }, [fasePartidos, selectedEstado]);

  const isListView = faseDetails && faseDetails.tipo !== 'grupo' && faseDetails.tipo !== 'liga' && faseDetails.tipo !== 'playoff';

  return (
    // Una sola vista: filtros en una línea fija arriba y el contenido (tabla/llave/partidos) ocupa el
    // resto con su propio scroll, dentro del panel de la página.
    <div className="flex h-full flex-col">
      {/* Selectors */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-100 p-2">
        <div className="min-w-0 flex-1 sm:flex-none sm:min-w-[160px]">
          <label htmlFor="temporada" className="sr-only">Temporada</label>
          <select
            id="temporada"
            value={selectedTemporada}
            onChange={(e) => onTemporadaChange(e.target.value)}
            className="block w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-2 pr-7 text-sm focus:border-brand-500 focus:ring-brand-500"
            disabled={noTemporadas}
          >
            {noTemporadas
              ? <option value="">Sin temporadas</option>
              : temporadas.map((t) => (
                  <option key={t._id} value={t._id}>{t.nombre}</option>
                ))
            }
          </select>
        </div>

        <div className="min-w-0 flex-1 sm:flex-none sm:min-w-[150px]">
          <label htmlFor="fase" className="sr-only">Fase</label>
          <select
            id="fase"
            value={selectedFase}
            onChange={(e) => onFaseChange(e.target.value)}
            className="block w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-2 pr-7 text-sm focus:border-brand-500 focus:ring-brand-500"
            disabled={!selectedTemporada || fases.length === 0}
          >
            <option value="">{fases.length === 0 ? 'Sin fases' : 'Seleccionar fase'}</option>
            {fases.map((f) => (
              <option key={f._id} value={f._id}>{f.nombre}</option>
            ))}
          </select>
        </div>

        {/* Estado filter — only relevant for plain-partidos view */}
        {isListView && (
          <div className="min-w-0 flex-1 sm:flex-none sm:min-w-[130px]">
            <label htmlFor="estado-resultados" className="sr-only">Estado</label>
            <select
              id="estado-resultados"
              value={selectedEstado}
              onChange={(e) => setSelectedEstado(e.target.value as EstadoFiltro)}
              className="block w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-2 pr-7 text-sm focus:border-brand-500 focus:ring-brand-500"
            >
              {(Object.keys(ESTADO_LABELS) as EstadoFiltro[]).map(k => (
                <option key={k} value={k}>{ESTADO_LABELS[k]}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain p-2 sm:p-3">
      {loading ? (
        <div className="p-12 text-center">
          <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-brand-600 border-t-transparent"></div>
          <p className="mt-2 text-sm text-slate-500">Cargando resultados...</p>
        </div>
      ) : noTemporadas ? (
        <div className="p-12 text-center">
          <p className="text-slate-500">Esta competencia no tiene temporadas registradas.</p>
        </div>
      ) : !selectedFase ? (
        <div className="p-12 text-center">
          <p className="text-slate-500">
            {fases.length === 0 && selectedTemporada
              ? 'La temporada seleccionada no tiene fases registradas.'
              : 'Seleccioná una fase para ver los resultados.'}
          </p>
        </div>
      ) : (
        <div className="h-full">
          {faseDetails?.tipo === 'grupo' || faseDetails?.tipo === 'liga' ? (
            <TablaPosiciones faseId={selectedFase} onEquipoClick={setSelectedTeam} zonasEnGrilla />
          ) : faseDetails?.tipo === 'playoff' ? (
            <>
              {/* Celular: una ronda por vez, sin scroll. Escritorio: el árbol completo, achicado para entrar. */}
              {/* El árbol (camino al campeón) en todos los tamaños; en celular se puede pasar a
                  "Rondas" para ver las tarjetas completas de una ronda. */}
              <MarcoEpico matches={fasePartidos}>
                {/* La doble eliminación no es un solo árbol: va siempre por rondas. */}
                {esDobleEliminacion(fasePartidos) ? <BracketMovil matches={fasePartidos} onMatchClick={onPartidoClick} /> : (
                <div className="flex h-full flex-col gap-2">
                  <div role="group" aria-label="Vista de la llave" className="flex shrink-0 self-end rounded-md bg-slate-100 p-0.5 text-2xs font-bold md:hidden">
                    {(['arbol', 'rondas'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={vistaLlave === v}
                        onClick={() => setVistaLlave(v)}
                        className={`rounded px-2 py-0.5 ${vistaLlave === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                      >
                        {v === 'arbol' ? 'Árbol' : 'Rondas'}
                      </button>
                    ))}
                  </div>
                  <div className="min-h-0 flex-1">
                    {vistaLlave === 'rondas' ? (
                      <div className="h-full md:hidden">
                        <BracketMovil matches={fasePartidos} onMatchClick={onPartidoClick} />
                      </div>
                    ) : null}
                    <div className={`h-full ${vistaLlave === 'rondas' ? 'hidden md:block' : ''}`}>
                      <ArbolLlave matches={fasePartidos} onMatchClick={onPartidoClick} />
                    </div>
                  </div>
                </div>
                )}
              </MarcoEpico>
            </>
          ) : (
            <>
              {filteredPartidos.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-slate-500">
                    {selectedEstado
                      ? 'No hay partidos que coincidan con ese estado.'
                      : 'No hay partidos registrados en esta fase.'}
                  </p>
                  {selectedEstado && (
                    <button
                      onClick={() => setSelectedEstado('')}
                      className="mt-2 text-sm text-brand-600 hover:underline"
                    >
                      Limpiar filtro
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <p className="text-xs text-muted mb-3">{filteredPartidos.length} partido{filteredPartidos.length !== 1 ? 's' : ''}</p>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredPartidos.map((partido) => (
                      <PartidoCard
                        key={partido.id}
                        partido={partido}
                        onClick={() => onPartidoClick(partido.id)}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
      </div>

      {selectedTeam && (
        <EquipoCompetenciaModal
          isOpen={!!selectedTeam}
          onClose={() => setSelectedTeam(null)}
          equipo={selectedTeam}
          competenciaId={competenciaId}
          temporadas={temporadas}
          initialTemporadaId={selectedTemporada || undefined}
          initialFaseId={selectedFase || undefined}
        />
      )}
    </div>
  );
};
