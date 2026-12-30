import { Link } from 'react-router-dom';
import type { EtapaStaffJugador } from '../services/jugadorService';

// En UTC: las fechas cargadas a mano son un día, sin hora.
const mes = (fecha: string) => new Date(fecha).toLocaleDateString('es-AR', { month: 'short', year: 'numeric', timeZone: 'UTC' }).replace('.', '');
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

const balance = (e: EtapaStaffJugador) =>
  [plural(e.ganados, 'ganado', 'ganados'), e.empatados > 0 && plural(e.empatados, 'empatado', 'empatados'), plural(e.perdidos, 'perdido', 'perdidos')].filter(Boolean).join(', ');

/** Equipos en los que estuvo en el cuerpo técnico, primero los actuales. */
export default function TrayectoriaStaff({ etapas }: { etapas: EtapaStaffJugador[] }) {
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
      {etapas.map((e) => (
        <li key={`${e.equipo._id}-${e.rol}-${e.desde}`} className="flex items-center gap-3 p-3 sm:p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-sm font-bold text-slate-600" aria-hidden="true">
            {e.equipo.escudo ? <img src={e.equipo.escudo} alt="" className="h-full w-full object-cover" /> : e.equipo.nombre.charAt(0)}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">{e.cargo}</p>
            <p className="break-words text-sm text-slate-700">
              <Link to={`/equipos/${e.equipo._id}`} className="font-medium text-brand-600 hover:underline">{e.equipo.nombre}</Link>
              {' · '}{e.hasta ? (mes(e.desde) === mes(e.hasta) ? mes(e.desde) : `${mes(e.desde)} a ${mes(e.hasta)}`) : `desde ${mes(e.desde)}`}
            </p>
            {e.partidos > 0 && (
              <p className="text-xs text-slate-600">{plural(e.partidos, 'partido', 'partidos')} del equipo: {balance(e)}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
