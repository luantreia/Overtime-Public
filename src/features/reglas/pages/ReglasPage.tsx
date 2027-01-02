import React from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { diferenciasFormato } from '../data/reglasSimplificadas';
import textos from '../data/reglasTexto.json';

// La versión para buscadores se arma en api/_paginas.js con los mismos textos.
const jsonLd = {
  '@type': 'FAQPage',
  mainEntity: textos.preguntas.map(({ p, r }) => ({ '@type': 'Question', name: p, acceptedAnswer: { '@type': 'Answer', text: r } })),
};

const ReglasPage: React.FC = () => {
  usePageTitle(textos.titulo, { description: textos.descripcion, jsonLd });
  return (
    <article className="mx-auto max-w-3xl space-y-8 pb-6 text-slate-800">
      <header className="space-y-3">
        <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">{textos.h1}</h1>
        <p>{textos.intro}</p>
        <Link to="/como-se-juega" className="inline-flex min-h-[44px] items-center rounded-lg bg-brand-600 px-4 font-bold text-white hover:bg-brand-700">
          Ver las jugadas animadas
        </Link>
      </header>

      {textos.secciones.map((s) => (
        <section key={s.titulo} className="space-y-2">
          <h2 className="text-xl font-bold text-slate-900">{s.titulo}</h2>
          <ul className="list-disc space-y-1.5 pl-5">{s.puntos.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      ))}

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-slate-900">Diferencias entre foam y cloth</h2>
        <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {diferenciasFormato.map((d) => (
            <div key={d.aspecto} className="space-y-1 p-4">
              <dt className="font-semibold text-slate-900">{d.aspecto}</dt>
              <dd><strong>Foam:</strong> {d.foam}</dd>
              <dd><strong>Cloth:</strong> {d.cloth}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Preguntas frecuentes</h2>
        {textos.preguntas.map(({ p, r }) => (
          <div key={p}>
            <h3 className="font-semibold text-slate-900">{p}</h3>
            <p className="mt-1">{r}</p>
          </div>
        ))}
      </section>

      <nav aria-label="Seguí con" className="flex flex-wrap gap-2">
        {textos.enlaces.slice(1).map(([ruta, texto]) => (
          <Link key={ruta} to={ruta} className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">{texto}</Link>
        ))}
      </nav>
    </article>
  );
};

export default ReglasPage;
