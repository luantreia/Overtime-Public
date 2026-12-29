import React from 'react';

/**
 * La única zona que se desliza en la ficha del equipo. El `pb-14` deja libre la franja del botón
 * flotante de comentarios; tabIndex y role permiten recorrerla con el teclado.
 */
export const ZonaLista: React.FC<{ etiqueta: string; children: React.ReactNode }> = ({ etiqueta, children }) => (
  <div
    tabIndex={0}
    role="region"
    aria-label={etiqueta}
    className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-lg pb-14 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 xl:pb-2"
  >
    {children}
  </div>
);
