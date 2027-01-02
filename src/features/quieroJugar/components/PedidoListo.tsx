import React from 'react';
import { Link } from 'react-router-dom';
import { diaLargo, enlaceAgendar, enlaceInvitar, enlaceMapa, type ActividadParaIr } from '../services/quieroIrService';

const boton = 'flex min-h-[48px] items-center justify-center rounded-lg px-4 font-bold';

/** Ya pidió ir: lo que necesita para llegar, y el momento de traer a alguien. */
const PedidoListo: React.FC<{ actividad: ActividadParaIr }> = ({ actividad: a }) => {
  const mapa = enlaceMapa(a.sede);
  const lugar = a.sede?.nombre || a.ubicacion;
  return (
    <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
      <div role="status">
        <h1 className="text-xl font-black text-slate-900">¡Recibimos tu pedido!</h1>
        <p className="mt-2 text-slate-700">Te escribimos por WhatsApp para confirmarte y contarte qué llevar.</p>
      </div>
      <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-800">
        <p className="font-bold first-letter:uppercase">{diaLargo(a.dia)}, {a.horaInicio}</p>
        <p>{a.nombre}</p>
        {lugar && <p>{lugar}</p>}
        {a.sede?.direccion && <p>{a.sede.direccion}</p>}
        {mapa && <a href={mapa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center font-semibold text-brand-700 underline underline-offset-2">Cómo llegar</a>}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold text-slate-800">Con alguien conocido es más fácil la primera vez.</p>
        <a href={enlaceInvitar(a)} target="_blank" rel="noopener noreferrer" className={`${boton} bg-emerald-700 text-white hover:bg-emerald-800`}>
          Invitar a alguien por WhatsApp
        </a>
        <a href={enlaceAgendar(a)} target="_blank" rel="noopener noreferrer" className={`${boton} border border-slate-300 text-slate-800 hover:bg-slate-50`}>
          Agendar en Google Calendar
        </a>
      </div>
      <Link to="/como-se-juega" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-brand-700 underline underline-offset-2">
        Mirá cómo se juega
      </Link>
    </div>
  );
};

export default PedidoListo;
