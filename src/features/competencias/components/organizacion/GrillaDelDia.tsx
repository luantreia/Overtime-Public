import React, { useState } from 'react';
import type { ActividadSemanal, EventoAgenda } from '../../services/afiliacionService';
import QuieroIr, { sePuedeIr } from '../../../quieroJugar/components/QuieroIr';
import { cuandoEvento, cuandoSemanal, Grupo } from './ActividadesOrganizacion';

type Item = ActividadSemanal | EventoAgenda;
export interface Franja { item: Item; inicio: number; fin: number; columna: number; columnas: number }

const ALTO_HORA = 64;
/** Las muy cortas ocupan esto igual: si no, no se pueden leer ni tocar. */
const MINIMO = 45;
const aMinutos = (hora: string) => { const [h, m] = hora.split(':').map(Number); return h * 60 + m; };
const aHora = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

const horario = (a: Item) => {
  if ('horaInicio' in a) {
    const inicio = aMinutos(a.horaInicio);
    const fin = aMinutos(a.horaFin);
    return { inicio, fin: fin <= inicio ? fin + 1440 : fin }; // termina de madrugada
  }
  const desde = new Date(a.fechaInicio);
  const inicio = desde.getHours() * 60 + desde.getMinutes();
  return { inicio, fin: inicio + Math.round((+new Date(a.fechaFin) - +desde) / 60000) };
};

/** Ubica cada actividad en su horario; las que se pisan se reparten el ancho en columnas. */
export const armarFranjas = (items: Item[]): Franja[] => {
  const orden = items.map((item) => ({ item, ...horario(item) })).sort((a, b) => a.inicio - b.inicio || a.fin - b.fin);
  const franjas: Franja[] = [];
  let grupo: Franja[] = [];
  let libres: number[] = []; // hasta cuándo está ocupada cada columna
  const cerrar = () => { grupo.forEach((f) => { f.columnas = libres.length; }); grupo = []; libres = []; };
  orden.forEach((x) => {
    if (libres.length && libres.every((h) => h <= x.inicio)) cerrar();
    const libre = libres.findIndex((h) => h <= x.inicio);
    const columna = libre < 0 ? libres.length : libre;
    libres[columna] = Math.max(x.fin, x.inicio + MINIMO);
    const franja = { ...x, columna, columnas: 1 };
    grupo.push(franja);
    franjas.push(franja);
  });
  cerrar();
  return franjas;
};

/** Los horarios del día. Al tocar una actividad, abajo aparece su detalle. */
const GrillaDelDia: React.FC<{ dia: string; items: Item[] }> = ({ dia, items }) => {
  const franjas = armarFranjas(items);
  const [elegida, setElegida] = useState(franjas[0]?.item._id);
  const desde = Math.floor(Math.min(...franjas.map((f) => f.inicio)) / 60);
  const hasta = Math.ceil(Math.max(...franjas.map((f) => Math.max(f.fin, f.inicio + MINIMO))) / 60);
  const y = (min: number) => ((min - desde * 60) / 60) * ALTO_HORA;
  const item = franjas.find((f) => f.item._id === elegida)?.item;

  return (
    <section aria-label="Actividades del día">
      <div className="relative mt-4" style={{ height: y(hasta * 60) }}>
        {Array.from({ length: hasta - desde + 1 }, (_, i) => (
          <div key={i} aria-hidden="true" className="absolute inset-x-0 flex -translate-y-1/2 items-center gap-2" style={{ top: i * ALTO_HORA }}>
            <span className="w-9 text-2xs text-slate-600">{aHora((desde + i) * 60)}</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>
        ))}
        <div className="absolute inset-y-0 left-11 right-0">
          {franjas.map(({ item: a, inicio, fin, columna, columnas }) => (
            <button
              key={a._id}
              type="button"
              aria-pressed={a._id === elegida}
              onClick={() => setElegida(a._id)}
              className={`absolute flex flex-col justify-start overflow-hidden break-words rounded-lg border px-1 py-1 sm:px-1.5 text-left text-2xs leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                a._id === elegida ? 'border-brand-700 bg-brand-700 text-white' : 'border-brand-200 bg-brand-50 text-slate-800 hover:border-brand-400'
              }`}
              style={{
                top: y(inicio) + 1,
                height: y(Math.max(fin, inicio + MINIMO)) - y(inicio) - 2,
                left: `${(columna / columnas) * 100}%`,
                width: `calc(${100 / columnas}% - 3px)`,
              }}
            >
              <span className="block font-bold">{aHora(inicio)} a {aHora(fin)}</span>
              <span className="line-clamp-2 font-semibold">{a.nombre}</span>
              {a.de && <span className="line-clamp-2">{a.de}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 border-t border-slate-200 pt-3" aria-live="polite">
        {item && ('horaInicio' in item
          ? <Grupo titulo="Todas las semanas" items={[item]} cuando={cuandoSemanal} sinBoton />
          : <Grupo titulo="Evento" items={[item]} cuando={cuandoEvento} sinBoton />)}
      </div>
      {/* Siempre a la vista: la grilla y el detalle no entran juntos en un celular. */}
      {item && sePuedeIr(item) && (
        <div className="sticky bottom-0 z-10 bg-white py-2">
          <QuieroIr actividad={item} dia={'horaInicio' in item ? dia : undefined} />
        </div>
      )}
    </section>
  );
};

export default GrillaDelDia;
