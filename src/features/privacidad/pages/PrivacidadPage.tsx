import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { decidir, useDecision } from '../../../shared/observabilidad/consentimiento';
import textos from '../data/textos.json';

const boton = 'min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-default disabled:opacity-60';

// La versión para buscadores se arma en api/_paginas.js con los mismos textos.
const PrivacidadPage: React.FC<{ idioma?: 'es' | 'en' }> = ({ idioma = 'es' }) => {
  const t = textos[idioma];
  const otro = idioma === 'es' ? 'en' : 'es';
  const decision = useDecision();
  usePageTitle(t.titulo, { description: t.descripcion });
  useEffect(() => {
    const anterior = document.documentElement.lang;
    document.documentElement.lang = idioma;
    return () => { document.documentElement.lang = anterior; };
  }, [idioma]);

  return (
    <article className="mx-auto max-w-3xl space-y-8 pb-6 text-slate-800">
      <header className="space-y-2">
        <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">{t.h1}</h1>
        <p className="text-sm text-slate-600">{t.actualizado}</p>
        <Link to={textos[otro].ruta} hrefLang={otro} className="inline-flex min-h-[44px] items-center font-semibold text-brand-700 hover:underline">{t.otroIdioma}</Link>
      </header>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-bold text-slate-900">{t.medicion.titulo}</h2>
        <p role="status">{t.medicion[decision ?? 'sin']}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={decision === 'no'} onClick={() => decidir('no')} className={boton}>{t.banner.rechazar}</button>
          <button type="button" disabled={decision === 'si'} onClick={() => decidir('si')} className={boton}>{t.banner.aceptar}</button>
        </div>
      </section>

      {t.secciones.map((s) => (
        <section key={s.titulo} className="space-y-2">
          <h2 className="text-xl font-bold text-slate-900">{s.titulo}</h2>
          <ul className="list-disc space-y-1.5 pl-5">{s.puntos.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      ))}

      <section className="space-y-2">
        <h2 className="text-xl font-bold text-slate-900">{t.contactoTitulo}</h2>
        <p>
          {t.contactoMail.split('{contacto}')[0]}
          <a href={`mailto:${textos.contacto}`} className="font-semibold text-brand-700 underline">{textos.contacto}</a>.
        </p>
      </section>
    </article>
  );
};

export default PrivacidadPage;
