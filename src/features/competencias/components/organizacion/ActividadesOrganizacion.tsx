import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Overlay } from 'overtime-kit';
import QuieroIr, { sePuedeIr } from '../../../quieroJugar/components/QuieroIr';
import { enlaceMapa } from '../../../quieroJugar/services/quieroIrService';
import type { ActividadSemanal, AgendaOrganizacion, EventoAgenda } from '../../services/afiliacionService';

export const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const NOMBRE_DIA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** Cuánto falta para la próxima vez, en minutos. La que ya arrancó hoy pasa a la semana que viene. */
const falta = (a: ActividadSemanal, ahora: Date) => {
  const [h, m] = a.horaInicio.split(':').map(Number);
  const minutos = ((DIAS.indexOf(a.diaSemana) - ahora.getDay() + 7) % 7) * 1440 + h * 60 + m - ahora.getHours() * 60 - ahora.getMinutes();
  return minutos < 0 ? minutos + 7 * 1440 : minutos;
};
export const ordenarSemanales = (lista: ActividadSemanal[], ahora = new Date()) =>
  [...lista].sort((a, b) => falta(a, ahora) - falta(b, ahora));

const QUIENES: Record<string, string> = { inscriptos: 'Hay que anotarse antes', solo_competencia: 'Sólo equipos de la competencia' };

export const cuandoSemanal = (a: ActividadSemanal) => `${NOMBRE_DIA[DIAS.indexOf(a.diaSemana)]} ${a.horaInicio} a ${a.horaFin}`;
export const cuandoEvento = (a: EventoAgenda) =>
  new Date(a.fechaInicio).toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export const Grupo = <T extends ActividadSemanal | EventoAgenda>({ titulo, items, cuando, dia, sinBoton }: {
  titulo: string;
  items: T[];
  cuando: (a: T) => string;
  /** El día abierto en el calendario (`YYYY-MM-DD`). Sin él, "Quiero ir" va a la próxima fecha. */
  dia?: string;
  sinBoton?: boolean;
}) => {
  if (!items.length) return null;
  return (
    <section>
      <h3 className="text-sm font-bold text-slate-900">{titulo}</h3>
      <ul className="mt-1 divide-y divide-slate-100">
        {items.map((a) => (
          <li key={a._id} className="py-2.5">
            <p className="text-sm font-semibold text-slate-900">{a.nombre}</p>
            <p className="text-xs text-slate-700 first-letter:uppercase">{cuando(a)}</p>
            {sePuedeIr(a) && <p className="text-xs font-semibold text-emerald-800">Abierta a cualquiera, no hace falta saber jugar</p>}
            {a.abiertoA && QUIENES[a.abiertoA] && <p className="text-xs text-slate-600">{QUIENES[a.abiertoA]}</p>}
            {a.descripcion && <p className="mt-0.5 whitespace-pre-line break-words text-xs text-slate-700">{a.descripcion}</p>}
            {a.de && <p className="text-xs text-slate-600">De {a.de}</p>}
            {a.sede?.direccion && <p className="text-xs text-slate-600">{a.sede.direccion}</p>}
            {a.sede
              ? (
                <span className="flex flex-wrap gap-x-4">
                  <Link to={`/sedes/${a.sede._id}`} className="inline-flex min-h-[44px] items-center text-xs font-semibold text-brand-700 hover:underline">{a.sede.nombre}</Link>
                  {enlaceMapa(a.sede) && <a href={enlaceMapa(a.sede)!} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center text-xs font-semibold text-brand-700 hover:underline">Cómo llegar</a>}
                </span>
              )
              : a.ubicacion && <p className="text-xs text-slate-600">{a.ubicacion}</p>}
            {!sinBoton && <QuieroIr actividad={a} dia={'diaSemana' in a ? dia : undefined} />}
          </li>
        ))}
      </ul>
    </section>
  );
};

/** Una línea con la próxima actividad; la lista entera se abre en un panel. */
const ActividadesOrganizacion: React.FC<{ agenda: Pick<AgendaOrganizacion, 'semanales' | 'eventos'> }> = ({ agenda }) => {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const semanales = ordenarSemanales(agenda.semanales);
  const { eventos } = agenda;
  const total = semanales.length + eventos.length;
  if (!total) return null;
  const primera = eventos[0] ? { nombre: eventos[0].nombre, cuando: cuandoEvento(eventos[0]) } : { nombre: semanales[0].nombre, cuando: cuandoSemanal(semanales[0]) };
  const cerrar = () => {
    setAbierto(false);
    // Overlay no devuelve el foco al cerrarse.
    setTimeout(() => boton.current?.focus(), 0);
  };

  return (
    <>
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierto(true)}
        className="flex min-h-[52px] w-full items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left shadow-sm hover:border-brand-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold text-slate-900">Actividades ({total})</span>
          <span className="block truncate text-xs text-slate-600">{primera.nombre} · {primera.cuando}</span>
        </span>
        <span aria-hidden="true" className="text-lg text-slate-500">›</span>
      </button>
      <Overlay isOpen={abierto} onClose={cerrar} presentacion="sheet" title="Actividades">
        <div className="space-y-4 p-4">
          <Grupo titulo="Próximas fechas" items={eventos} cuando={cuandoEvento} />
          <Grupo titulo="Todas las semanas" items={semanales} cuando={cuandoSemanal} />
        </div>
      </Overlay>
    </>
  );
};

export default ActividadesOrganizacion;
