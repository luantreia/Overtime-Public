import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { ETAPAS, TEXTOS, categorias, grupos, historia, introduccion, nombreCategoria, pais, podio, type Idioma } from '../datos';

// La versión para buscadores se arma en api/_paginas.js con los mismos datos y textos.
const enlace = 'font-semibold text-brand-700 hover:underline';
const celda = 'px-3 py-2 text-left';
const boton = 'inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50';

const Tabla: React.FC<{ titulo: string; columnas: string[]; children: React.ReactNode }> = ({ titulo, columnas, children }) => (
  // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- la tabla se desplaza de costado: tiene que poder recibir foco
  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white" tabIndex={0} role="region" aria-label={titulo}>
    <table className="w-full text-sm text-slate-800">
      <caption className="sr-only">{titulo}</caption>
      <thead className="bg-slate-50 text-xs text-slate-600">
        <tr>{columnas.map((c) => <th key={c} scope="col" className={celda}>{c}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  </div>
);

const Mundial2026Page: React.FC<{ idioma?: Idioma }> = ({ idioma = 'es' }) => {
  const t = TEXTOS[idioma];
  const otro = TEXTOS[idioma === 'es' ? 'en' : 'es'];
  usePageTitle(t.titulo, { description: t.descripcion });

  useEffect(() => {
    const anterior = document.documentElement.lang;
    document.documentElement.lang = idioma;
    return () => { document.documentElement.lang = anterior; };
  }, [idioma]);

  const equipo = (id: string) => <Link to={`/equipos/${id}`} className={enlace}>{pais(id, idioma)}</Link>;

  return (
    <article className="mx-auto max-w-4xl space-y-8 pb-6">
      <header className="space-y-3">
        <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">{t.h1}</h1>
        <p className="text-slate-700">{introduccion(idioma)}</p>
        <Link to={otro.ruta} hrefLang={idioma === 'es' ? 'en' : 'es'} className={`inline-flex min-h-[44px] items-center ${enlace}`}>{t.otroIdioma}</Link>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-slate-900">{t.campeones}</h2>
        <Tabla titulo={t.campeones} columnas={[t.categoria, t.campeon, t.subcampeon, t.tercero]}>
          {categorias.map((c) => (
            <tr key={c.id}>
              <th scope="row" className={`${celda} font-semibold`}>{nombreCategoria(c, idioma)}</th>
              {podio(c).map((id, i) => <td key={id} className={celda}>{i === 0 && <span aria-hidden="true">🏆 </span>}{equipo(id)}</td>)}
            </tr>
          ))}
        </Tabla>
      </section>

      {categorias.map((c) => {
        const nombre = nombreCategoria(c, idioma);
        return (
          <section key={c.id} className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">{nombre}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {ETAPAS.map((etapa) => (
                <div key={etapa}>
                  <h3 className="text-sm font-bold text-slate-700">{t[etapa]}</h3>
                  <ul>
                    {c.llave.filter((p) => p.etapa === etapa).map((p) => (
                      <li key={p.id}>
                        <Link to={`/partidos/${p.id}`} className="inline-flex min-h-[32px] items-center text-sm text-slate-800 hover:underline">
                          {pais(p.local, idioma)} {p.ml} - {p.mv} {pais(p.visitante, idioma)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <details className="rounded-xl border border-slate-200 bg-white p-4">
              <summary className="min-h-[24px] cursor-pointer font-semibold text-slate-900">{t.grupos}</summary>
              <div className="mt-3 space-y-4">
                {grupos(c).map(({ grupo, filas }) => (
                  <div key={grupo} className="space-y-1">
                    <h3 className="text-sm font-bold text-slate-700">{t.grupo} {grupo}</h3>
                    <Tabla titulo={`${nombre}, ${t.grupo} ${grupo}`} columnas={['#', t.equipo, t.pts, t.pj, t.gep, t.dif]}>
                      {filas.map((f) => (
                        <tr key={f.equipo}>
                          <td className={celda}>{f.pos}</td><td className={celda}>{equipo(f.equipo)}</td><td className={celda}>{f.pts}</td>
                          <td className={celda}>{f.pj}</td><td className={`${celda} whitespace-nowrap`}>{f.g}-{f.e}-{f.p}</td><td className={celda}>{f.dif}</td>
                        </tr>
                      ))}
                    </Tabla>
                  </div>
                ))}
              </div>
            </details>
            <Link to={`/competencias/${c.id}`} className={`inline-flex min-h-[44px] items-center text-sm ${enlace}`}>{t.verTodo.replace('{categoria}', nombre)}</Link>
          </section>
        );
      })}

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-slate-900">{t.historia}</h2>
        <Tabla titulo={t.historia} columnas={[t.anio, ...categorias.map((c) => nombreCategoria(c, idioma))]}>
          {historia().map(({ anio, campeones }) => (
            <tr key={anio}>
              <th scope="row" className={celda}>{anio}</th>
              {campeones.map((id, i) => <td key={categorias[i].id} className={celda}>{id ? pais(id, idioma) : '—'}</td>)}
            </tr>
          ))}
        </Tabla>
      </section>

      <nav aria-label={t.mas} className="flex flex-wrap gap-2">
        <Link to="/reglas-dodgeball" className={boton}>{t.reglas}</Link>
        <Link to="/quiero-jugar" className={boton}>{t.jugar}</Link>
      </nav>
    </article>
  );
};

export default Mundial2026Page;
