import { TrophyIcon } from '@heroicons/react/24/outline';
import type { LeaderboardItem } from '../../competencias/services/rankedService';

/**
 * Tabla de ranking compacta, la misma en /ranking y en el leaderboard de cada competencia:
 * posición (el 1 en dorado), jugador, PJ y G-P (desde sm), rating y último cambio. Cabecera fija;
 * el scroll lo pone el contenedor. `filtro` busca por nombre conservando la posición real.
 */
const Delta = ({ v }: { v?: number }) =>
  !v ? (
    <span className="w-9 text-right text-2xs tabular-nums text-muted">—</span>
  ) : (
    <span className={`w-9 text-right text-2xs font-bold tabular-nums ${v > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
      {v > 0 ? '+' : ''}
      {Math.round(v)}
    </span>
  );

export const TablaRanking = ({
  items,
  cargando,
  filtro = '',
  vacio = 'Sin jugadores rankeados todavía.',
  onJugador,
}: {
  items: LeaderboardItem[];
  cargando?: boolean;
  filtro?: string;
  vacio?: string;
  onJugador: (j: { id: string; name: string }) => void;
}) => {
  if (cargando) {
    return (
      <div className="space-y-2 p-3" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-8 animate-pulse rounded bg-slate-100" />
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        <TrophyIcon className="h-10 w-10 text-muted" aria-hidden="true" />
        <p className="text-sm font-semibold text-slate-700">{vacio}</p>
      </div>
    );
  }
  const q = filtro.trim().toLowerCase();
  const filas = items.map((it, i) => ({ it, pos: i + 1 })).filter(({ it }) => !q || (it.playerName ?? '').toLowerCase().includes(q));
  const abrir = (it: LeaderboardItem) => onJugador({ id: it.playerId, name: it.playerName || 'Jugador' });

  return (
    <table className="w-full text-sm">
      <thead className="sticky top-0 z-10 bg-slate-50 text-2xs uppercase tracking-wider text-muted">
        <tr>
          <th scope="col" className="w-10 px-3 py-2 text-left font-semibold">#</th>
          <th scope="col" className="px-2 py-2 text-left font-semibold">Jugador</th>
          <th scope="col" className="hidden px-2 py-2 text-right font-semibold sm:table-cell">PJ</th>
          <th scope="col" className="hidden px-2 py-2 text-right font-semibold sm:table-cell">G-P</th>
          <th scope="col" className="px-2 py-2 text-right font-semibold">Rating</th>
          <th scope="col" className="px-3 py-2 text-right font-semibold">Últ.</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {filas.map(({ it, pos }) => (
          <tr key={it.playerId} onClick={() => abrir(it)} className="cursor-pointer hover:bg-slate-50">
            <td className={`px-3 py-1.5 font-black tabular-nums ${pos === 1 ? 'text-amber-600' : pos <= 3 ? 'text-slate-700' : 'text-muted'}`}>{pos}</td>
            <td className="max-w-0 px-2 py-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  abrir(it);
                }}
                className="block w-full truncate text-left font-semibold text-slate-900 hover:text-brand-600"
              >
                {it.playerName || 'Jugador'}
              </button>
            </td>
            <td className="hidden px-2 py-1.5 text-right tabular-nums text-slate-600 sm:table-cell">{it.matchesPlayed}</td>
            <td className="hidden px-2 py-1.5 text-right tabular-nums text-slate-600 sm:table-cell">
              {it.wins ?? 0}-{it.losses ?? 0}
            </td>
            <td className="px-2 py-1.5 text-right font-black tabular-nums text-slate-900">{Math.round(it.rating)}</td>
            <td className="px-3 py-1.5 text-right">
              <Delta v={it.lastDelta} />
            </td>
          </tr>
        ))}
        {filas.length === 0 && (
          <tr>
            <td colSpan={6} className="px-3 py-6 text-center text-sm text-muted">
              Nadie coincide con “{filtro}”.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
};

export default TablaRanking;
