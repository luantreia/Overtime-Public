import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { esLod, type Certamen } from '../services/certamenService';

/** Las otras categorías de la misma edición, para pasar de una a otra sin volver atrás. */
const CategoriasCertamen: React.FC<{ certamen: Certamen; competenciaId: string; temporadaId: string; tab: string }> = ({ certamen, competenciaId, temporadaId, tab }) => {
  const actual = useRef<HTMLAnchorElement>(null);
  const edicion = certamen.ediciones.find((e) => e.categorias.some((c) => c.temporada === temporadaId));
  // En LoD la temporada es el cuarto del año, el mismo para todas.
  const temporada = esLod(certamen) ? temporadaId : '';
  const opciones = edicion?.categorias
    ?? certamen.categorias.map((c) => ({ competencia: c._id, temporada, modalidad: c.modalidad, categoria: c.categoria }));

  // Puede quedar fuera de la vista en la tira. A mano: scrollIntoView también movería la página.
  useEffect(() => {
    const a = actual.current;
    const tira = a?.parentElement?.parentElement;
    if (a && tira) tira.scrollLeft = a.offsetLeft - (tira.clientWidth - a.offsetWidth) / 2;
  }, [competenciaId, edicion?._id]);

  if (opciones.length < 2) return null;
  return (
    <nav aria-label="Categorías" className="shrink-0">
      <ul className="relative flex gap-1.5 overflow-x-auto pb-1">
        {opciones.map((c) => {
          const es = c.competencia === competenciaId;
          const busqueda = new URLSearchParams({ ...(tab !== 'info' ? { tab } : {}), ...(c.temporada ? { temporada: c.temporada } : {}) }).toString();
          return (
            <li key={c.competencia} className="shrink-0">
              <Link
                ref={es ? actual : undefined}
                to={`/competencias/${c.competencia}${busqueda ? `?${busqueda}` : ''}`}
                replace
                aria-current={es ? 'page' : undefined}
                className={`flex min-h-[40px] items-center whitespace-nowrap rounded-full px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
                  es ? 'bg-brand-600 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:border-brand-300'
                }`}
              >
                {c.modalidad} {c.categoria}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default CategoriasCertamen;
