import React from 'react';
import { Link } from 'react-router-dom';
import { Overlay } from 'overtime-kit';
import { diferenciasFormato, escenasExplicadas } from '../data/reglasSimplificadas';
import { registrarEvento } from '../../../shared/observabilidad/medicion';
import type { FormatoDodgeball } from '../types';

const REFERENCIAS = [
  { color: 'bg-red-600', texto: 'Equipo rojo' },
  { color: 'bg-blue-600', texto: 'Equipo azul' },
  { color: 'bg-gradient-to-r from-red-400 to-blue-400', texto: 'Shaggers' },
  { color: 'bg-slate-400', texto: 'Eliminados' },
  { color: 'bg-orange-500', texto: 'Pelota que elimina' },
  { color: 'bg-amber-300', texto: 'Pelota sin activar' },
  { color: 'border-2 border-amber-500', texto: 'A quién mirar' },
];

export const Referencias: React.FC = () => (
  <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
    {REFERENCIAS.map((ref) => (
      <li key={ref.texto} className="flex items-center gap-1.5 text-xs text-slate-600">
        <span className={`h-3 w-3 rounded-full ${ref.color}`} aria-hidden="true" />
        {ref.texto}
      </li>
    ))}
  </ul>
);

interface PanelProps {
  abierto: boolean;
  onCerrar: () => void;
}

export const PanelAyuda: React.FC<PanelProps> = ({ abierto, onCerrar }) => (
  <Overlay isOpen={abierto} onClose={onCerrar} presentacion="sheet" title="Las ocho jugadas, en corto">
    <Referencias />
    <ol className="mt-4 space-y-3">
      {escenasExplicadas.map((escena) => (
        <li key={escena.id} className="text-sm leading-snug text-slate-600">
          <span className="font-bold text-slate-900">
            <span aria-hidden="true">{escena.emoji}</span> {escena.titulo}.
          </span>{' '}
          {escena.resumen}
        </li>
      ))}
    </ol>
    <Link
      to="/reglamento"
      className="mt-4 flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700"
    >
      Ver el reglamento completo
    </Link>
  </Overlay>
);

export const PanelDiferencias: React.FC<PanelProps & { formato: FormatoDodgeball }> = ({ abierto, onCerrar, formato }) => (
  <Overlay isOpen={abierto} onClose={onCerrar} presentacion="sheet" size="xl" title="Cloth vs. Foam">
    <table className="w-full table-fixed text-left text-xs leading-snug text-slate-700 sm:text-sm">
      <caption className="sr-only">Diferencias de reglas entre Cloth y Foam</caption>
      <thead>
        <tr>
          <th scope="col" className={`rounded-t-lg p-2 font-bold text-amber-800 ${formato === 'cloth' ? 'bg-amber-100' : ''}`}>
            Cloth
          </th>
          <th scope="col" className={`rounded-t-lg p-2 font-bold text-sky-800 ${formato === 'foam' ? 'bg-sky-100' : ''}`}>
            Foam
          </th>
        </tr>
      </thead>
      {diferenciasFormato.map((fila) => (
        <tbody key={fila.aspecto} className="border-t border-slate-200">
          <tr>
            <th scope="rowgroup" colSpan={2} className="px-2 pt-2 font-bold text-slate-900">
              {fila.aspecto}
            </th>
          </tr>
          <tr className="align-top">
            <td className={`p-2 ${formato === 'cloth' ? 'bg-amber-50' : ''}`}>{fila.cloth}</td>
            <td className={`p-2 ${formato === 'foam' ? 'bg-sky-50' : ''}`}>{fila.foam}</td>
          </tr>
        </tbody>
      ))}
    </table>
  </Overlay>
);

/** Aparece sobre la cancha cuando termina la última jugada. */
export const CierreReglas: React.FC<{ onRepetir: () => void }> = ({ onRepetir }) => (
  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white/95 p-4 text-center">
    <h2 className="text-lg font-black text-slate-900">Ya sabés lo básico</h2>
    <p className="text-sm text-slate-600">Falta lo mejor: jugarlo.</p>
    <Link
      to="/quiero-jugar"
      onClick={() => registrarEvento('reglas_clic_jugar')}
      className="mt-1 flex min-h-11 w-full max-w-xs items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white active:bg-brand-700"
    >
      Quiero jugar
    </Link>
    <Link
      to="/reglamento"
      className="flex min-h-11 w-full max-w-xs items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700"
    >
      Ver el reglamento completo
    </Link>
    <button type="button" onClick={onRepetir} className="min-h-11 px-4 text-sm font-semibold text-brand-700">
      Ver de nuevo desde el principio
    </button>
  </div>
);
