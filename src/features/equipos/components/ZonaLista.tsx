import React from 'react';

/**
 * La única zona que se desliza en la ficha del equipo. El `pb-14` deja libre la franja del botón
 * flotante de comentarios. No lleva tabIndex: su contenido son enlaces y botones, que ya dan foco.
 */
export const ZonaLista: React.FC<{ etiqueta: string; children: React.ReactNode }> = ({ etiqueta, children }) => (
  <div
    role="region"
    aria-label={etiqueta}
    className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-14 xl:pb-2"
  >
    {children}
  </div>
);
