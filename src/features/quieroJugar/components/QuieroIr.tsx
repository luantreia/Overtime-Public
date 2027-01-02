import React from 'react';
import { Link } from 'react-router-dom';
import { enlaceIr } from '../services/quieroIrService';

interface Props {
  actividad: { _id: string; nombre: string; tipo: string; abiertoA?: string };
  /** `YYYY-MM-DD`. Sin día va a la próxima fecha. */
  dia?: string;
}

/** Las jornadas figuran abiertas por defecto, pero las juegan los equipos de la liga. */
export const sePuedeIr = (a: Props['actividad']) => a.abiertoA === 'cualquiera' && a.tipo !== 'jornada';

const QuieroIr: React.FC<Props> = ({ actividad, dia }) => {
  if (!sePuedeIr(actividad)) return null;
  const cuando = dia && new Date(`${dia}T00:00:00Z`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', timeZone: 'UTC' }).replace(',', '');
  return (
    <Link
      to={enlaceIr(actividad._id, dia)}
      aria-label={`Quiero ir${cuando ? ` el ${cuando}` : ''} a ${actividad.nombre}`}
      className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700"
    >
      Quiero ir{cuando ? ` el ${cuando}` : ''}
    </Link>
  );
};

export default QuieroIr;
