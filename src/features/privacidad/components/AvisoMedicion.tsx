import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { decidir, hayMedicion, useDecision } from '../../../shared/observabilidad/consentimiento';
import textos from '../data/textos.json';

const boton = 'min-h-[44px] flex-1 rounded-lg border border-brand-600 bg-white px-4 text-sm font-bold text-brand-700 hover:bg-brand-50';

/** Pide permiso para medir. Aceptar y rechazar pesan lo mismo, y no tapa el uso del sitio. */
const AvisoMedicion: React.FC = () => {
  const decision = useDecision();
  const { pathname } = useLocation();
  if (decision || !hayMedicion()) return null;
  const idioma = pathname.startsWith('/en/') || !/^(es|ca|gl|eu)/i.test(navigator.language || 'es') ? 'en' : 'es';
  const t = textos[idioma];
  return (
    <section
      lang={idioma}
      aria-label={t.banner.nombre}
      className="fixed inset-x-3 bottom-[calc(var(--alto-barra-inferior,4rem)+0.75rem)] z-[60] mx-auto max-w-lg space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl lg:bottom-6 lg:left-6 lg:right-auto lg:mx-0"
    >
      <p className="text-sm text-slate-800">
        {t.banner.texto}{' '}
        <Link to={t.ruta} className="font-semibold text-brand-700 underline">{t.banner.mas}</Link>
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => decidir('no')} className={boton}>{t.banner.rechazar}</button>
        <button type="button" onClick={() => decidir('si')} className={boton}>{t.banner.aceptar}</button>
      </div>
    </section>
  );
};

export default AvisoMedicion;
