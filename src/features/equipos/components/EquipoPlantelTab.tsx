import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { formatDate } from '../../../shared/utils/formatDate';
import { EquipoService, type Equipo } from '../services/equipoService';
import { esSoloCuerpoTecnico } from '../../../shared/utils/cuerpoTecnico';
import { Tabs } from 'overtime-kit';
import { ZonaLista } from './ZonaLista';

interface EquipoPlantelTabProps {
  equipo: Equipo;
}

const groupByJugador = (list: any[]) => {
  const map = new Map<string, { jugador: any; contratos: any[] }>();
  list.forEach((je: any) => {
    const jid = je.jugador?._id || je.jugador?.id;
    if (!jid) return;
    if (!map.has(jid)) map.set(jid, { jugador: je.jugador, contratos: [] });
    map.get(jid)!.contratos.push(je);
  });
  return Array.from(map.values()).map((g) => ({
    ...g,
    contratos: g.contratos.sort((a, b) => new Date(b.desde || 0).getTime() - new Date(a.desde || 0).getTime()),
  }));
};

const TarjetaIntegrante: React.FC<{ jugador: any; contratos: any[] }> = ({ jugador, contratos }) => (
  <Link
    to={`/jugadores/${jugador?._id || jugador?.id}`}
    className="flex items-center gap-3 p-2 bg-white border border-slate-200 rounded-xl hover:border-brand-200 transition-colors"
  >
    <div className="h-10 w-10 rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden border border-slate-100 flex-shrink-0">
      {jugador?.foto ? (
        <img src={jugador.foto} alt={jugador.nombre} className="h-full w-full object-cover" />
      ) : (
        <span className="text-base font-bold text-muted">{jugador?.nombre?.charAt(0) || '?'}</span>
      )}
    </div>
    <div className="flex-1 min-w-0">
      <div className="text-sm font-bold text-slate-900 truncate">
        {jugador?.nombre}
      </div>
      {contratos.length === 1 ? (
        <div className="text-xs text-slate-500 flex items-center gap-2">
          {contratos[0].numeroCamiseta && (
            <span className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-slate-700">#{contratos[0].numeroCamiseta}</span>
          )}
          <span className="capitalize">{contratos[0].rol || 'Jugador'}</span>
        </div>
      ) : (
        <div className="mt-1 space-y-0.5">
          <span className="text-2xs font-bold text-brand-600 uppercase tracking-wider">{contratos.length} contratos</span>
          {contratos.map((c: any) => (
            <div key={c._id} className="text-[11px] text-muted flex items-center gap-1.5">
              <span className="capitalize">{c.rol || 'jugador'}</span>
              <span>·</span>
              <span>{c.desde ? formatDate(c.desde) : '—'} – {c.hasta ? formatDate(c.hasta) : 'presente'}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  </Link>
);

export const EquipoPlantelTab: React.FC<EquipoPlantelTabProps> = ({ equipo }) => {
  const [activeTab, setActiveTab] = useState<'actual' | 'historial'>('actual');
  const [filtroCategoria, setFiltroCategoria] = useState('todos');
  const equipoId = equipo._id || equipo.id || '';

  const { data: categorias = [] } = useQuery({
    queryKey: ['equipo-categorias', equipoId],
    queryFn: () => EquipoService.getCategorias(equipoId),
    enabled: !!equipoId,
  });

  const { jugadoresActivos, jugadoresHistorial } = useMemo(() => {
    if (!equipo?.jugadoresEquipos) return { jugadoresActivos: [], jugadoresHistorial: [] };

    const hoy = new Date();

    const activos = equipo.jugadoresEquipos.filter((je: any) => {
      if (je.estado !== 'aceptado') return false;
      if (!je.hasta) return true;
      return new Date(je.hasta) >= hoy;
    });

    const historial = equipo.jugadoresEquipos.filter((je: any) => {
      if (je.estado === 'baja') return true;
      if (je.estado === 'aceptado' && je.hasta && new Date(je.hasta) < hoy) return true;
      return false;
    });

    return { jugadoresActivos: activos, jugadoresHistorial: historial };
  }, [equipo]);

  const jugadoresActivosAgrupados = useMemo(() => groupByJugador(jugadoresActivos), [jugadoresActivos]);
  const jugadoresHistorialAgrupados = useMemo(() => groupByJugador(jugadoresHistorial), [jugadoresHistorial]);

  const grupoSeleccionado = useMemo(
    () => categorias.find((g) => `${g.modalidad}|${g.categoria}` === filtroCategoria) || null,
    [categorias, filtroCategoria]
  );

  const jugadoresActivosFiltrados = useMemo(() => {
    if (filtroCategoria === 'todos') return jugadoresActivosAgrupados;
    const idsPermitidos = new Set((grupoSeleccionado?.jugadoresActuales || []).map((j) => j.id));
    return jugadoresActivosAgrupados.filter(({ jugador }) => idsPermitidos.has(jugador?._id || jugador?.id));
  }, [jugadoresActivosAgrupados, filtroCategoria, grupoSeleccionado]);

  const jugadoresHistorialFiltrados = useMemo(() => {
    if (filtroCategoria === 'todos') return jugadoresHistorialAgrupados;
    const idsPermitidos = new Set((grupoSeleccionado?.jugadoresHistorial || []).map((j) => j.id));
    return jugadoresHistorialAgrupados.filter(({ jugador }) => idsPermitidos.has(jugador?._id || jugador?.id));
  }, [jugadoresHistorialAgrupados, filtroCategoria, grupoSeleccionado]);

  const gruposActivos = [
    { titulo: 'Jugadores', integrantes: jugadoresActivosFiltrados.filter((g) => !esSoloCuerpoTecnico(g.contratos)) },
    { titulo: 'Cuerpo técnico', integrantes: jugadoresActivosFiltrados.filter((g) => esSoloCuerpoTecnico(g.contratos)) },
  ].filter((g) => g.integrantes.length > 0);

  return (
    <div className="flex h-full flex-col gap-2.5">
      <div className="flex shrink-0 items-center justify-between gap-2">
        {categorias.length > 0 && (
          <select
            value={filtroCategoria}
            onChange={(e) => setFiltroCategoria(e.target.value)}
            aria-label="Categoría"
            className="h-11 min-w-0 flex-1 truncate rounded-lg border border-slate-300 py-1.5 pl-2 pr-7 text-sm focus:border-brand-500 focus:ring-brand-500 sm:flex-none"
          >
            <option value="todos">Todas las categorías</option>
            {categorias.map((g) => (
              <option key={`${g.modalidad}|${g.categoria}`} value={`${g.modalidad}|${g.categoria}`}>
                {g.modalidad} · {g.categoria}
              </option>
            ))}
          </select>
        )}
        <Tabs
          aria-label="Plantel"
          variante="segmentado"
          items={[{ id: 'actual', label: 'Actual' }, { id: 'historial', label: 'Historial' }]}
          value={activeTab}
          onChange={setActiveTab}
          className="shrink-0"
        />
      </div>

      <ZonaLista etiqueta="Integrantes del plantel">
        {activeTab === 'actual' ? (
          jugadoresActivosFiltrados.length > 0 ? (
            <div className="space-y-4">
              {gruposActivos.map(({ titulo, integrantes }) => (
                <section key={titulo} aria-label={titulo}>
                  <h3 className="mb-1.5 text-sm font-semibold text-slate-700">
                    {titulo} <span className="font-normal text-muted">({integrantes.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {integrantes.map(({ jugador, contratos }) => (
                      <TarjetaIntegrante key={jugador?._id || jugador?.id} jugador={jugador} contratos={contratos} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-white p-6 border border-slate-100 text-center">
              <div className="mx-auto h-12 w-12 text-muted mb-4 text-center flex justify-center">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-12 h-12">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.998 5.998 0 00-12 0m12 0c0-1.657-1.343-3-3-3m-3 3c0-1.657-1.343-3-3-3m-3 3c0-1.657-1.343-3-3-3m-3 3a5.998 5.998 0 0112 0" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-slate-900">Sin jugadores activos</h3>
              <p className="text-sm text-slate-500 mt-2">No se encontraron jugadores con contrato vigente en este equipo.</p>
            </div>
          )
        ) : jugadoresHistorialFiltrados.length > 0 ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {jugadoresHistorialFiltrados.map(({ jugador, contratos }) => (
              <Link
                key={jugador?._id || jugador?.id}
                to={`/jugadores/${jugador?._id || jugador?.id}`}
                className="flex items-center gap-3 p-2 bg-white border border-slate-200 rounded-xl opacity-75 hover:opacity-100 transition-opacity"
              >
                <div className="h-10 w-10 rounded-lg bg-slate-50 flex items-center justify-center overflow-hidden grayscale flex-shrink-0">
                  {jugador?.foto ? (
                    <img src={jugador.foto} alt={jugador.nombre} className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-base font-bold text-muted">{jugador?.nombre?.charAt(0) || '?'}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {jugador?.nombre}
                  </div>
                  {contratos.length === 1 ? (
                    <div className="text-xs text-slate-500">
                      {contratos[0].hasta ? `Hasta: ${formatDate(contratos[0].hasta)}` : 'Contrato finalizado'}
                    </div>
                  ) : (
                    <div className="mt-1 space-y-0.5">
                      <span className="text-2xs font-bold text-slate-500 uppercase tracking-wider">{contratos.length} contratos anteriores</span>
                      {contratos.map((c: any) => (
                        <div key={c._id} className="text-[11px] text-muted">
                          {c.desde ? formatDate(c.desde) : '—'} – {c.hasta ? formatDate(c.hasta) : 'Contrato finalizado'}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-white p-6 border border-slate-100 text-center">
            <p className="text-slate-500">No hay historial de antiguos jugadores disponible.</p>
          </div>
        )}
      </ZonaLista>
    </div>
  );
};
