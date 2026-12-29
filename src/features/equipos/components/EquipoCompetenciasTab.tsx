import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CompetenciaService } from '../../competencias/services/competenciaService';
import { EmptyState } from '../../../shared/components/EmptyState/EmptyState';
import { EquipoHistoriaModal } from './EquipoHistoriaModal';
import { EquipoCompetenciaModal } from '../../competencias/components/EquipoCompetenciaModal';
import { ZonaLista } from './ZonaLista';
import type { Equipo } from '../services/equipoService';

interface EquipoCompetenciasTabProps {
  equipo: Equipo;
  equipoId: string;
}

export const EquipoCompetenciasTab: React.FC<EquipoCompetenciasTabProps> = ({ equipo, equipoId }) => {
  const [historiaAbierta, setHistoriaAbierta] = useState(false);
  const [temporadaModal, setTemporadaModal] = useState<{
    cid: string;
    temporadas: { _id: string; nombre: string }[];
    temporadaId: string;
  } | null>(null);

  const competenciaIds = useMemo(() => {
    const ids = (equipo?.participaciontemporadas || [])
      .map((p: any) => p?.temporada?.competencia)
      .filter(Boolean)
      .map((c: any) => (typeof c === 'string' ? c : c?._id || c?.id));
    return Array.from(new Set(ids));
  }, [equipo]);

  const { data: competenciasMap = {} } = useQuery({
    queryKey: ['equipo-competencias-info', competenciaIds.join(',')],
    queryFn: async () => {
      const results = await Promise.all(
        competenciaIds.map((cid: string) => CompetenciaService.getById(cid).catch(() => null))
      );
      const map: Record<string, any> = {};
      results.forEach((comp, i) => {
        if (comp) map[competenciaIds[i]] = comp;
      });
      return map;
    },
    enabled: competenciaIds.length > 0,
  });

  const competenciasAgrupadas = useMemo(() => {
    const groups = new Map<string, { cid: string | undefined; comp: any; temporadas: any[] }>();
    (equipo?.participaciontemporadas || []).forEach((p: any) => {
      const cid = typeof p?.temporada?.competencia === 'string'
        ? p.temporada.competencia
        : (p?.temporada?.competencia?._id || p?.temporada?.competencia?.id);
      const key = cid || 'sin-competencia';
      if (!groups.has(key)) {
        groups.set(key, { cid, comp: cid ? competenciasMap[cid] : null, temporadas: [] });
      }
      groups.get(key)!.temporadas.push(p);
    });
    return Array.from(groups.values());
  }, [equipo, competenciasMap]);

  return (
    <div className="flex h-full flex-col gap-2.5">
          {(equipo.participaciontemporadas?.length || 0) > 0 && (
            <button
              type="button"
              onClick={() => setHistoriaAbierta(true)}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 self-end rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition-colors hover:border-brand-200 hover:text-brand-600"
            >
              🕒 Ver línea de tiempo
            </button>
          )}
      <ZonaLista etiqueta="Competencias del equipo">
        {(equipo.participaciontemporadas?.length || 0) === 0 ? (
          <EmptyState message="Este equipo aún no participa en ninguna competencia registrada." />
        ) : (
          <div className="grid gap-2.5 lg:grid-cols-2">
            {competenciasAgrupadas.map(({ cid, comp, temporadas }) => {
              const organizacion = comp?.organizacion;

              return (
                <div key={cid || 'sin-competencia'} className="p-3 bg-white border border-slate-200 rounded-xl hover:border-brand-200 transition-colors">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {comp ? (
                          <Link to={`/competencias/${cid}`} className="hover:text-brand-600 hover:underline">
                            {comp.nombre}
                          </Link>
                        ) : (
                          <span>Competencia</span>
                        )}
                      </div>
                      {organizacion?.nombre && (
                        <Link
                          to={`/organizaciones/${organizacion._id || organizacion.id}`}
                          className="text-xs text-slate-500 hover:text-brand-600 hover:underline"
                        >
                          {organizacion.nombre}
                        </Link>
                      )}
                    </div>
                    <span className="flex-shrink-0 text-xs text-muted">
                      {temporadas.length} temporada{temporadas.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {temporadas.map((p: any) => {
                      const gano = p?.temporada?.ganador && String(p.temporada.ganador) === String(equipoId);
                      return (
                        <button
                          type="button"
                          key={p._id}
                          disabled={!cid || !p?.temporada?._id}
                          onClick={() => cid && p?.temporada?._id && setTemporadaModal({
                            cid,
                            temporadas: temporadas
                              .filter((t: any) => t?.temporada?._id)
                              .map((t: any) => ({ _id: t.temporada._id, nombre: t.temporada.nombre })),
                            temporadaId: p.temporada._id,
                          })}
                          className="inline-flex min-h-[36px] items-center gap-1 text-xs px-3 py-1 rounded-full bg-slate-100 text-slate-700 hover:bg-brand-50 hover:text-brand-700 transition-colors disabled:cursor-default disabled:hover:bg-slate-100 disabled:hover:text-slate-700"
                        >
                          {p.temporada?.nombre}
                          {gano && <span title="Campeón de esta temporada">🏆</span>}
                          <span className="text-muted capitalize">· {p.estado || 'activo'}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ZonaLista>

      {historiaAbierta && (
        <EquipoHistoriaModal
          equipo={equipo}
          equipoId={equipoId}
          competenciasMap={competenciasMap}
          isOpen={historiaAbierta}
          onClose={() => setHistoriaAbierta(false)}
          onVerTemporada={({ competenciaId, temporadaId, temporadas }) => {
            setHistoriaAbierta(false);
            setTemporadaModal({ cid: competenciaId, temporadas, temporadaId });
          }}
        />
      )}

      {temporadaModal && (
        <EquipoCompetenciaModal
          isOpen={!!temporadaModal}
          onClose={() => setTemporadaModal(null)}
          equipo={{ _id: equipoId, nombre: equipo.nombre, escudo: equipo.escudo }}
          competenciaId={temporadaModal.cid}
          temporadas={temporadaModal.temporadas}
          initialTemporadaId={temporadaModal.temporadaId}
        />
      )}
    </div>
  );
};
