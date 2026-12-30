import React from 'react';
import { Link } from 'react-router-dom';
import type { Partido } from '../../../partidos/services/partidoService';
import type { ItemCompetencia } from '../../utils/agruparCompetencias';
import { diaPartido, formatDate, formatFechaPartido } from '../../../../shared/utils/formatDate';
import type { AgendaOrganizacion } from '../../services/afiliacionService';
import ActividadesOrganizacion from './ActividadesOrganizacion';
import { nombreCorto } from './partidosOrganizacion';

const MAX_LIGAS = 6;

const Escudo = ({ equipo }: { equipo?: Partido['equipoLocal'] }) =>
  equipo?.escudo ? (
    <img src={equipo.escudo} alt="" loading="lazy" className="h-6 w-6 shrink-0 object-contain" />
  ) : (
    <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-2xs font-bold text-slate-600">
      {(equipo?.nombre || '?').charAt(0).toUpperCase()}
    </span>
  );

const FilaPartido = ({ partido: p, organizacion }: { partido: Partido; organizacion: string }) => {
  const conMarcador = p.estado === 'finalizado' || p.estado === 'en_juego';
  return (
    <li>
      <Link
        to={`/partidos/${p.id}`}
        className="block px-3 py-2.5 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500"
      >
        <span className="flex items-center gap-2 text-2xs text-muted">
          {p.estado === 'en_juego' && <span className="rounded bg-red-600 px-1.5 font-bold uppercase text-white">Vivo</span>}
          <span className="shrink-0 font-semibold">
            {/* Jugado: sólo el día. Muchos se cargaron sin hora y saldrían como 00:00. */}
            {p.estado === 'finalizado' ? formatDate(diaPartido(p.fecha)) : formatFechaPartido(p.fecha)}
          </span>
          {p.competencia?.nombre && <span className="truncate">{nombreCorto(p.competencia.nombre, organizacion)}</span>}
        </span>
        <span className="mt-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm font-semibold text-slate-900">
          <span className="flex min-w-0 items-center gap-2">
            <Escudo equipo={p.equipoLocal} />
            <span className="truncate">{p.equipoLocal?.nombre || 'A definir'}</span>
          </span>
          <span className={conMarcador ? 'font-black tabular-nums' : 'text-xs text-muted'}>
            {conMarcador ? `${p.marcadorLocal ?? 0} - ${p.marcadorVisitante ?? 0}` : 'vs'}
          </span>
          <span className="flex min-w-0 items-center justify-end gap-2 text-right">
            <span className="truncate">{p.equipoVisitante?.nombre || 'A definir'}</span>
            <Escudo equipo={p.equipoVisitante} />
          </span>
        </span>
      </Link>
    </li>
  );
};

export interface InicioOrganizacionProps {
  organizacion: string;
  ligas: ItemCompetencia[];
  /** Próximos o, si no hay ninguno con fecha, los últimos resultados. */
  partidos: Partido[];
  sonResultados: boolean;
  cargando: boolean;
  error: boolean;
  onVerLigas: () => void;
  /** Propias y de sus afiliados. */
  agenda?: AgendaOrganizacion;
}

const InicioOrganizacion: React.FC<InicioOrganizacionProps> = ({ organizacion, ligas, partidos, sonResultados, cargando, error, onVerLigas, agenda }) => {
  const hayActividades = !!agenda && agenda.semanales.length + agenda.eventos.length > 0;
  return (
  <div className="flex h-full flex-col gap-3 lg:grid lg:grid-cols-[20rem_1fr]">
    {(ligas.length > 0 || hayActividades) && (
    <div className="shrink-0 space-y-3">
    {ligas.length > 0 && (
      <section aria-labelledby="org-ligas">
        <div className="mb-1.5 flex items-center justify-between">
          <h2 id="org-ligas" className="text-sm font-bold text-slate-900">En curso y próximas</h2>
          {ligas.length > MAX_LIGAS && (
            <button type="button" onClick={onVerLigas} className="-my-3 py-3 text-xs font-semibold text-brand-700 hover:underline">
              Ver las {ligas.length}
            </button>
          )}
        </div>
        <ul className="grid grid-cols-2 gap-1.5 lg:grid-cols-1 lg:gap-2">
          {ligas.slice(0, MAX_LIGAS).map((c) => (
            <li key={c.id} className="min-w-0">
              <Link
                to={c.enlace}
                className="flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold leading-tight text-slate-800 shadow-sm hover:border-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 lg:min-h-[52px] lg:text-sm"
              >
                <span className="min-w-0">
                  <span className="line-clamp-2">{c.esGrupo ? c.nombre : nombreCorto(c.nombre || 'Competencia', organizacion)}</span>
                  {c.esGrupo && <span className="block text-2xs font-medium text-muted">{c.detalle}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    )}
    {agenda && <ActividadesOrganizacion agenda={agenda} />}
    </div>
    )}
    <section aria-labelledby="org-partidos" className={`flex min-h-0 flex-1 flex-col ${ligas.length === 0 && !hayActividades ? 'lg:col-span-2' : ''}`}>
      <h2 id="org-partidos" className="mb-1.5 shrink-0 text-sm font-bold text-slate-900">
        {sonResultados ? 'Últimos resultados' : 'Próximos partidos'}
      </h2>
      {partidos.length > 0 ? (
        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white pb-14 shadow-sm lg:pb-0">
          {partidos.slice(0, 12).map((p) => <FilaPartido key={p.id} partido={p} organizacion={organizacion} />)}
        </ul>
      ) : (
        <p className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center text-sm text-muted">
          {cargando ? 'Cargando partidos…' : error ? 'No se pudieron cargar los partidos.' : 'Todavía no hay partidos con fecha.'}
        </p>
      )}
    </section>
  </div>
  );
};

export default InicioOrganizacion;
