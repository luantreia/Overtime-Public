// Versión para bots de /mundial-2026 y /privacidad (es y en), y /reglas-dodgeball. Usa los mismos datos y textos que
// las páginas de src/features/mundial y src/features/reglas.
const datos = require('../src/features/mundial/data/mundial2026.json');
const textos = require('../src/features/mundial/data/textos.json');
const reglas = require('../src/features/reglas/data/reglasTexto.json');
const privacidad = require('../src/features/privacidad/data/textos.json');
const { esc } = require('./_fichas');

const ETAPAS = ['final', 'tercer_puesto', 'semifinal', 'cuartos', 'octavos'];
const lista = (filas) => `<ul>${filas.map((f) => `<li>${f}</li>`).join('')}</ul>`;
const tabla = (titulo, columnas, filas) => `<table><caption>${esc(titulo)}</caption><thead><tr>${columnas.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>`
  + `<tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

function mundial(idioma) {
  const t = textos[idioma];
  const pais = (id) => esc(textos.paises[datos.equipos[id]]?.[idioma === 'es' ? 0 : 1] ?? datos.equipos[id]);
  const equipo = (id) => `<a href="/equipos/${id}">${pais(id)}</a>`;
  const nombre = (c) => `${c.modalidad} ${t[c.categoria]}`;
  const cats = datos.categorias;
  const selecciones = new Set(cats.flatMap((c) => [...c.tabla.map((f) => f.equipo), ...c.llave.flatMap((p) => [p.local, p.visitante])]));
  const de = (c, etapa) => { const p = c.llave.find((x) => x.etapa === etapa); return p.ml > p.mv ? [p.local, p.visitante] : [p.visitante, p.local]; };
  const anios = [...new Set(cats.flatMap((c) => c.historial.map((h) => h.anio)))].sort().reverse();
  const intro = t.intro.replace('{partidos}', cats.reduce((n, c) => n + c.partidos, 0)).replace('{selecciones}', selecciones.size);

  const cuerpo = `<p>${esc(intro)}</p><h2>${t.campeones}</h2>`
    + tabla(t.campeones, [t.categoria, t.campeon, t.subcampeon, t.tercero], cats.map((c) => [nombre(c), equipo(c.campeon), equipo(de(c, 'final')[1]), equipo(de(c, 'tercer_puesto')[0])]))
    + cats.map((c) => `<h2>${nombre(c)}</h2>`
      + ETAPAS.map((e) => `<h3>${t[e]}</h3>${lista(c.llave.filter((p) => p.etapa === e).map((p) => `<a href="/partidos/${p.id}">${pais(p.local)} ${p.ml} - ${p.mv} ${pais(p.visitante)}</a>`))}`).join('')
      + `<h3>${t.grupos}</h3>` + [...new Set(c.tabla.map((f) => f.grupo))].sort().map((g) => tabla(`${nombre(c)}, ${t.grupo} ${g}`, ['#', t.equipo, t.pts, t.pj, t.gep, t.dif],
        c.tabla.filter((f) => f.grupo === g).sort((a, b) => a.pos - b.pos).map((f) => [f.pos, equipo(f.equipo), f.pts, f.pj, `${f.g}-${f.e}-${f.p}`, f.dif]))).join('')
      + `<p><a href="/competencias/${c.id}">${t.verTodo.replace('{categoria}', nombre(c))}</a></p>`).join('')
    + `<h2>${t.historia}</h2>` + tabla(t.historia, [t.anio, ...cats.map(nombre)], anios.map((a) => [a, ...cats.map((c) => { const h = c.historial.find((x) => x.anio === a); return h ? pais(h.campeon) : '—'; })]))
    + `<p><a href="/reglas-dodgeball">${t.reglas}</a> · <a href="${textos[idioma === 'es' ? 'en' : 'es'].ruta}">${t.otroIdioma}</a></p>`;
  return {
    titulo: t.titulo, h1: t.h1, descripcion: t.descripcion, cuerpo, idioma,
    alternativas: { es: textos.es.ruta, en: textos.en.ruta, 'x-default': textos.en.ruta },
    jsonLd: { '@type': 'SportsEvent', sport: 'Dodgeball', startDate: '2026-12-07', endDate: '2026-12-12',
      location: { '@type': 'Country', name: idioma === 'es' ? 'Tailandia' : 'Thailand' }, organizer: { '@type': 'SportsOrganization', name: 'World Dodgeball Federation' } },
  };
}

const paginaReglas = {
  titulo: reglas.titulo, h1: reglas.h1, descripcion: reglas.descripcion,
  cuerpo: `<p>${esc(reglas.intro)}</p>`
    + reglas.secciones.map((s) => `<h2>${esc(s.titulo)}</h2>${lista(s.puntos.map(esc))}`).join('')
    + `<h2>Preguntas frecuentes</h2>${reglas.preguntas.map(({ p, r }) => `<h3>${esc(p)}</h3><p>${esc(r)}</p>`).join('')}`
    + lista(reglas.enlaces.map(([ruta, texto]) => `<a href="${ruta}">${esc(texto)}</a>`)),
  jsonLd: { '@type': 'FAQPage', mainEntity: reglas.preguntas.map(({ p, r }) => ({ '@type': 'Question', name: p, acceptedAnswer: { '@type': 'Answer', text: r } })) },
};

const paginaPrivacidad = (idioma) => {
  const t = privacidad[idioma];
  return {
    titulo: t.titulo, h1: t.h1, descripcion: t.descripcion, idioma, jsonLd: { '@type': 'WebPage' },
    alternativas: { es: privacidad.es.ruta, en: privacidad.en.ruta },
    cuerpo: `<p>${esc(t.actualizado)}</p>` + t.secciones.map((s) => `<h2>${esc(s.titulo)}</h2>${lista(s.puntos.map(esc))}`).join('')
      + `<h2>${esc(t.contactoTitulo)}</h2><p>${esc(privacidad.contacto ? t.contactoMail.replace('{contacto}', privacidad.contacto) : t.contactoBoton)}</p>`,
  };
};

module.exports = { privacidad: paginaPrivacidad('es'), 'en/privacy': paginaPrivacidad('en'), 'mundial-2026': mundial('es'), 'en/world-championship-2026': mundial('en'), 'reglas-dodgeball': paginaReglas };
