import React from 'react';
import { Link } from 'react-router-dom';
import Anfitrionas from './Anfitrionas';
import type { Anfitriona } from '../services/certamenService';
import { mapEstadoVariante } from '../../../shared/utils/competenciaEstado';
import { type Competencia } from '../services/competenciaService';

const ESTADO = { proximamente: 'Próxima', en_curso: 'En curso', finalizada: 'Finalizada', cancelada: 'Cancelada' };

interface CompetenciaHeaderProps {
  competencia: Competencia;
  isRanked: boolean;
  onBack: () => void;
  /** La edición a la que pertenece, si es categoría de un certamen con varias. */
  enlaceCertamen?: string;
  /** Quién recibe la temporada elegida. */
  anfitrionas?: Anfitriona[];
}

/**
 * Encabezado compacto (una o dos líneas): volver, nombre, organización y chips de modalidad,
 * categoría, ranked y estado. La descripción larga queda en la pestaña Información.
 */
export const CompetenciaHeader: React.FC<CompetenciaHeaderProps> = ({ competencia, isRanked, onBack, enlaceCertamen, anfitrionas }) => {
  const c = competencia as any;
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        aria-label="Volver"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg text-slate-600 hover:bg-slate-200"
      >
        ←
      </button>
      {(c.foto || c.imagen || c.organizacion?.logo) && (
        <img src={c.foto || c.imagen || c.organizacion?.logo} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-white object-cover ring-1 ring-slate-200" />
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-black tracking-tight text-slate-900 sm:text-xl">
          {enlaceCertamen ? <Link to={enlaceCertamen} className="hover:underline">{c.certamen.nombre}</Link> : competencia.nombre}
        </h1>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {c.organizacion?.nombre && (
            <Link to={`/organizaciones/${c.organizacion._id || c.organizacion.id}`} className="truncate font-medium text-brand-600 hover:underline">
              {c.organizacion.nombre}
            </Link>
          )}
          <span className="rounded-full bg-brand-50 px-2 py-0.5 font-medium text-brand-700">{c.modalidad || 'General'}</span>
          <span className="rounded-full bg-purple-50 px-2 py-0.5 font-medium text-purple-700">{c.categoria || 'General'}</span>
          {isRanked && <span className="rounded-full bg-yellow-50 px-2 py-0.5 font-medium text-yellow-800">🏆 Ranked</span>}
          {competencia.estado && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">{ESTADO[mapEstadoVariante(competencia.estado)]}</span>
          )}
          <Anfitrionas lista={anfitrionas} />
        </div>
      </div>
    </div>
  );
};
