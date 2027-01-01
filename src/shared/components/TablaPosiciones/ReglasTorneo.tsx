import React from 'react';
import type { ReglasTabla } from '../../../features/competencias/services/tablaFaseService';

type Cantidades = Pick<ReglasTabla, 'descienden' | 'ascienden' | 'promocion'>;

/** "Baja 1, suben 2 y hay 1 partido de promoción". Mismo texto que ve la organización. */
export const resumenReglas = ({ descienden: d, ascienden: s, promocion: p }: Cantidades) => {
  if (!d && !s && !p) return 'Nadie cambia de división';
  const partes = [
    d ? `${d === 1 ? 'baja' : 'bajan'} ${d}` : 'no baja nadie directo',
    s ? `${s === 1 ? 'sube' : 'suben'} ${s}` : 'no sube nadie directo',
    p ? `${p === 1 ? 'hay 1 partido' : `hay ${p} partidos`} de promoción` : 'no hay promoción',
  ];
  const texto = `${partes[0]}, ${partes[1]} y ${partes[2]}`;
  return texto[0].toUpperCase() + texto.slice(1);
};

/** Las reglas de ascenso del torneo y, si se tocaron con el torneo empezado, cuándo y qué decían. */
export const ReglasTorneo: React.FC<{ reglas: ReglasTabla; className: string }> = ({ reglas, className }) => {
  const { cambio } = reglas;
  const ahora = resumenReglas(reglas);
  const antes = cambio && (cambio.antes ? resumenReglas(cambio.antes) : 'No había reglas');
  return (
    <div className={`mb-3 rounded-lg px-3 py-2 text-xs leading-snug ${className}`}>
      <p><b>Entre divisiones:</b> {ahora}.</p>
      {cambio && (
        <p className="mt-1">
          La organización cambió las reglas el {new Date(cambio.en).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}, con
          el torneo empezado.{antes !== ahora && ` Antes: ${antes!.charAt(0).toLowerCase()}${antes!.slice(1)}.`}
        </p>
      )}
    </div>
  );
};
