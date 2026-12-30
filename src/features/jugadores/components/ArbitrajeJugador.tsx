import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PartidoCard from '../../../shared/components/PartidoCard/PartidoCard';
import type { ArbitrajeJugador as Arbitraje } from '../services/jugadorService';

const POR_PAGINA = 20;

/** Cuántas veces estuvo en cada puesto y en qué partidos. */
export default function ArbitrajeJugador({ arbitraje }: { arbitraje: Arbitraje }) {
  const navigate = useNavigate();
  const [visibles, setVisibles] = useState(POR_PAGINA);
  const { puestos, partidos } = arbitraje;
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {puestos.map((p) => (
          <div key={p.rol} className="flex flex-col-reverse rounded-xl border border-slate-200 px-4 py-3">
            <dt className="text-xs font-medium text-slate-600">{p.puesto}</dt>
            <dd className="text-2xl font-black text-slate-900">{p.cantidad}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        {partidos.slice(0, visibles).map(({ partido, puestos: suyos }) => (
          <PartidoCard
            key={partido.id}
            partido={partido}
            onClick={() => navigate(`/partidos/${partido.id}`)}
            actions={<span className="text-xs font-semibold text-slate-700">{suyos.join(' · ')}</span>}
          />
        ))}
      </div>
      {partidos.length > visibles && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibles((v) => v + POR_PAGINA)}
            className="min-h-11 rounded-lg border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            Ver más partidos
          </button>
        </div>
      )}
    </div>
  );
}
