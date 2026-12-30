import React, { useEffect, useRef, useState } from 'react';

export interface SetData {
  numeroSet: number;
  marcadorLocal: number;
  marcadorVisitante: number;
  tiempo?: string;
  /** La duración se calculó a partir de la fuente, no la midió la consola. */
  tiempoEstimado?: boolean;
  ganador?: 'local' | 'visitante' | 'empate';
}

const COLOR = {
  local: { punto: 'bg-red-600', texto: 'text-red-600' },
  visitante: { punto: 'bg-brand-600', texto: 'text-brand-600' },
  empate: { punto: 'bg-amber-600', texto: 'text-amber-700' },
  pendiente: { punto: 'bg-slate-500', texto: 'text-slate-600' },
};

/** Línea de sets con el marcador acumulado y, abajo y siempre en el mismo lugar, el detalle del elegido. */
const SetsPartido: React.FC<{ sets: SetData[]; local: string; visitante: string }> = ({ sets, local, visitante }) => {
  const [elegido, setElegido] = useState<number | null>(null);
  const actual = sets.find((s) => s.numeroSet === elegido) ?? sets[sets.length - 1];
  const tira = useRef<HTMLDivElement>(null);
  const numero = actual?.numeroSet;
  // El elegido (al abrir, el último) siempre a la vista, también al girar el celular.
  useEffect(() => {
    const el = tira.current;
    if (!el) return undefined;
    const centrar = () => {
      const b = el.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (b) el.scrollLeft += b.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - b.offsetWidth) / 2;
    };
    centrar();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(centrar);
    ro.observe(el);
    return () => ro.disconnect();
  }, [numero]);
  if (!actual) return null;

  const resultado = (s: SetData) =>
    s.ganador === 'empate' ? 'Empate' : s.ganador === 'local' ? `Ganó ${local}` : s.ganador === 'visitante' ? `Ganó ${visitante}` : 'Sin definir';
  let l = 0;
  let v = 0;
  const acumulados = sets.map((s) => {
    l += s.marcadorLocal;
    v += s.marcadorVisitante;
    return `${l}-${v}`;
  });

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div ref={tira} role="group" aria-label="Sets" className="flex shrink-0 items-start overflow-x-auto pb-1">
        {sets.map((s, i) => {
          const activo = s.numeroSet === actual.numeroSet;
          return (
            <React.Fragment key={s.numeroSet}>
              {i > 0 && <span aria-hidden="true" className="mt-[21px] h-0.5 w-2 shrink-0 bg-slate-200" />}
              <button
                type="button"
                onClick={() => setElegido(s.numeroSet)}
                aria-pressed={activo}
                aria-label={`Set ${s.numeroSet}, ${resultado(s)}, van ${acumulados[i]}`}
                className={`flex min-w-[44px] shrink-0 flex-col items-center gap-1 rounded-lg px-1 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${activo ? 'bg-slate-100' : ''}`}
              >
                <span className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white ${COLOR[s.ganador ?? 'pendiente'].punto}`}>
                  {s.numeroSet}
                </span>
                <span className="whitespace-nowrap text-2xs font-semibold tabular-nums text-slate-600">{acumulados[i]}</span>
              </button>
            </React.Fragment>
          );
        })}
      </div>

      <div className="flex min-h-0 flex-1 flex-col justify-center gap-3 rounded-xl bg-slate-50 p-3" aria-live="polite">
        <div className="text-center">
          <h2 className="text-sm font-semibold text-slate-600">Set {actual.numeroSet}</h2>
          <p className={`line-clamp-2 text-lg font-bold ${COLOR[actual.ganador ?? 'pendiente'].texto}`}>{resultado(actual)}</p>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-center">
          {[[local, actual.marcadorLocal], [visitante, actual.marcadorVisitante]].map(([nombre, puntos], i) => (
            <div key={i} className="min-w-0">
              <dt className="truncate text-xs text-slate-600">{nombre}</dt>
              <dd className="text-xl font-bold tabular-nums text-slate-900">{puntos} <span className="text-xs font-medium text-slate-600">pts</span></dd>
            </div>
          ))}
        </dl>
        {actual.tiempo && (
          <p className="text-center text-xs text-slate-600">{actual.tiempoEstimado ? 'Duración aprox.' : 'Duración'} <span className="font-bold tabular-nums text-slate-900">{actual.tiempo}</span></p>
        )}
      </div>
    </div>
  );
};

export default SetsPartido;
