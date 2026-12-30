import React from 'react';
import { Link } from 'react-router-dom';
import type { AfiliacionesOrganizacion as Datos, Afiliado, FichaAfiliacion } from '../../services/afiliacionService';

const Grupo: React.FC<{ titulo: string; items: (FichaAfiliacion | Afiliado)[]; ruta: string; onIr: () => void }> = ({ titulo, items, ruta, onIr }) => {
  if (!items.length) return null;
  return (
    <section>
      <h3 className="text-sm font-bold text-slate-900">{titulo}</h3>
      <ul className="mt-1 divide-y divide-slate-100">
        {items.map((i) => (
          <li key={i._id}>
            <Link to={`${ruta}/${i._id}`} onClick={onIr} className="flex min-h-[48px] items-center gap-3 py-1 hover:bg-slate-50">
              {i.imagen
                ? <img src={i.imagen} alt="" loading="lazy" className="h-8 w-8 shrink-0 rounded-full bg-white object-contain" />
                : <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">{i.nombre.charAt(0)}</span>}
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-900">{i.nombre}</span>
                {'via' in i && i.via && <span className="block truncate text-xs text-slate-600">Por {i.via}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

/** A quién pertenece la organización y quiénes le pertenecen, con el origen de los que llegan por otra. */
const AfiliacionesOrganizacion: React.FC<{ datos: Datos; onIr: () => void }> = ({ datos, onIr }) => (
  <div className="space-y-4 p-4">
    <Grupo titulo="Afiliada a" items={datos.afiliadoA} ruta="/organizaciones" onIr={onIr} />
    <Grupo titulo={`Organizaciones afiliadas (${datos.organizaciones.length})`} items={datos.organizaciones} ruta="/organizaciones" onIr={onIr} />
    <Grupo titulo={`Equipos afiliados (${datos.equipos.length})`} items={datos.equipos} ruta="/equipos" onIr={onIr} />
  </div>
);

export default AfiliacionesOrganizacion;
