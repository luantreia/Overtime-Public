import React from 'react';
import { accionable } from '../../utils/accionable';

export interface JugadorPartido {
  id: string;
  nombre: string;
  foto?: string;
  equipo: 'local' | 'visitante';
  posicion?: string;
  stats?: {
    puntos?: number;
    asistencias?: number;
    rebotes?: number;
    delta?: number;
  };
}

type Props = {
  jugadores: JugadorPartido[];
  local: string;
  visitante: string;
  /** En partidos ranked, tocar un jugador abre su historial. */
  onJugador?: (id: string, nombre: string) => void;
};

const Fila: React.FC<{ jugador: JugadorPartido; onJugador?: Props['onJugador'] }> = ({ jugador, onJugador }) => {
  const { stats } = jugador;
  const delta = onJugador && stats?.delta != null ? Number(stats.delta) : null;
  const detalle = [
    jugador.posicion,
    delta === null && stats?.puntos != null && `${stats.puntos} pts`,
    delta === null && stats?.asistencias != null && `${stats.asistencias} ast`,
  ].filter(Boolean).join(' · ');
  return (
    <li>
      <div
        {...accionable(onJugador ? () => onJugador(jugador.id, jugador.nombre) : undefined)}
        className={`flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-50 px-2 py-1 ${
          onJugador ? 'cursor-pointer hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500' : ''
        }`}
      >
        <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-100 text-2xs font-bold text-brand-700" aria-hidden="true">
          {(jugador.nombre || 'P').split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
          {jugador.foto && (
            <img src={jugador.foto} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" onError={(e) => { (e.target as HTMLImageElement).classList.add('hidden'); }} />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span title={jugador.nombre} className="line-clamp-2 break-words text-xs font-medium leading-tight text-slate-900 sm:text-sm">{jugador.nombre}</span>
          {detalle && <span className="block truncate text-2xs text-slate-600">{detalle}</span>}
          {delta !== null && (
            <span className={`block text-2xs font-bold tabular-nums ${delta >= 0 ? 'text-green-700' : 'text-red-600'}`}>
              {delta > 0 ? '+' : ''}{delta.toFixed(3)} ELO
            </span>
          )}
        </span>
      </div>
    </li>
  );
};

/** Un equipo al lado del otro. Es la única zona con scroll propio de la ficha. */
const JugadoresPartido: React.FC<Props> = ({ jugadores, local, visitante, onJugador }) => (
  // Con foco para poder bajar con el teclado cuando los jugadores no son botones.
  // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
  <div tabIndex={0} role="region" aria-label="Jugadores" className="grid h-full grid-cols-2 content-start gap-x-2 overflow-y-auto pb-14 overscroll-contain focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500">
    {([['local', local], ['visitante', visitante]] as const).map(([lado, nombre]) => {
      const lista = jugadores.filter((j) => j.equipo === lado);
      return (
        <section key={lado} aria-label={nombre} className="min-w-0">
          <h2 className="sticky top-0 z-10 flex gap-1 bg-white px-1 pb-1.5 text-sm font-semibold text-slate-900">
            <span className="truncate" title={nombre}>{nombre}</span> <span className="shrink-0 font-medium text-slate-600">({lista.length})</span>
          </h2>
          {lista.length > 0 ? (
            <ul className="space-y-1">{lista.map((j) => <Fila key={j.id} jugador={j} onJugador={onJugador} />)}</ul>
          ) : (
            <p className="px-1 text-xs text-slate-600">Sin jugadores cargados</p>
          )}
        </section>
      );
    })}
  </div>
);

export default JugadoresPartido;
