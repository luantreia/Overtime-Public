import React from 'react';
import type { ActividadDeSede } from '../services/sedeService';

const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const NOMBRE_DIA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábados', 'Domingos'];
const TIPO: Record<string, string> = { lod: 'Ranked', recreativo: 'Recreativo', jornada: 'Jornada', evento: 'Evento', taller: 'Taller' };

/** Qué pasa todas las semanas en una sede: lo abierto con su horario, lo cerrado sólo avisado. */
const ActividadSede: React.FC<{ actividad?: ActividadDeSede }> = ({ actividad }) => {
  if (!actividad) return null;
  const abiertas = [...actividad.abiertas].sort(
    (a, b) => DIAS.indexOf(a.diaSemana) - DIAS.indexOf(b.diaSemana) || a.horaInicio.localeCompare(b.horaInicio),
  );
  return (
    <span className="mt-2 block space-y-1 text-sm">
      {abiertas.map((a) => (
        <span key={a._id} className="block text-slate-700">
          <span className="font-semibold text-emerald-800">
            {NOMBRE_DIA[DIAS.indexOf(a.diaSemana)]} {a.horaInicio} a {a.horaFin}
          </span>
          {' · '}{TIPO[a.tipo] ?? a.nombre}{a.abiertoA === 'inscriptos' && ' · con inscripción'}
        </span>
      ))}
      {actividad.cerrada && (
        <span className="block text-slate-600"><span aria-hidden="true">🔒 </span>{abiertas.length ? 'También hay actividad cerrada de equipo' : 'Actividad de equipo, cerrada'}</span>
      )}
    </span>
  );
};

export default ActividadSede;
