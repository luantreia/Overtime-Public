// /sitemap.xml es un índice; cada /sitemap-<parte>.xml trae un solo tipo de ficha.
// Dividido porque armarlo entero tardaba 12 s (casi todo, partidos) y el buscador puede no esperar tanto.
const { getJson, pedir, origen, esLoD } = require('./_comun');

const FIJAS = ['/', '/competencias', '/partidos', '/equipos', '/jugadores', '/ranking', '/como-se-juega', '/reglamento', '/reglas-dodgeball', '/privacidad', '/en/privacy', '/mundial-2026', '/en/world-championship-2026', '/quiero-jugar', '/sedes', '/empezar', '/lod', '/tv', '/minijuegos'];
const SIMPLES = ['competencias', 'equipos', 'organizaciones', 'sedes'];

// Tipos con muchas fichas: van en varios archivos. `minimo` es cuántos anunciar si la API no responde.
// En partidos, sólo los jugados o por jugarse: el resto lleva noindex (ver _fichas.js).
const PAGINADOS = {
  jugadores: { porArchivo: 1000, minimo: 2, filtro: '' },
  partidos: { porArchivo: 500, minimo: 7, filtro: '&confiables=true' },
};

const COMPLETO = 'public, s-maxage=21600, stale-while-revalidate=86400';
const PROVISORIO = 'public, s-maxage=300';

const items = (r) => (Array.isArray(r) ? r : r?.items || r?.data || []);

function enviar(res, etiqueta, filas, cache) {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<${etiqueta} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${filas.join('\n')}\n</${etiqueta}>\n`);
}

function fallar(res, estado) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(estado).send(estado === 404 ? 'No existe' : 'Reintentar más tarde');
}

async function indice(res, base) {
  const tipos = Object.entries(PAGINADOS);
  const conteos = await Promise.all(tipos.map(([e, { filtro }]) => getJson(`/${e}?limit=1${filtro}`, 5000)));
  const partes = ['paginas', ...SIMPLES];
  tipos.forEach(([e, { porArchivo, minimo }], i) => {
    const total = conteos[i]?.total;
    const archivos = total ? Math.ceil(total / porArchivo) : minimo;
    for (let n = 1; n <= archivos; n++) partes.push(`${e}-${n}`);
  });
  const filas = partes.map((p) => `  <sitemap><loc>${base}/sitemap-${p}.xml</loc></sitemap>`);
  enviar(res, 'sitemapindex', filas, conteos.every((c) => c?.total) ? COMPLETO : PROVISORIO);
}

async function fichas(res, base, e, pagina) {
  const { porArchivo = 1000, filtro = '' } = PAGINADOS[e] || {};
  const { dato } = await pedir(`/${e}?limit=${porArchivo}&page=${pagina}${filtro}`, 25000);
  // Sin respuesta, 503: el buscador reintenta. Un archivo vacío le diría que esas fichas ya no están.
  if (!dato) return fallar(res, 503);
  const lista = items(dato);
  if (!lista.length) return fallar(res, 404);

  const filas = lista.filter((it) => it?._id && !esLoD(it)).map((it) => {
    const lastmod = it.updatedAt ? `<lastmod>${String(it.updatedAt).slice(0, 10)}</lastmod>` : '';
    return `  <url><loc>${base}/${e}/${it._id}</loc>${lastmod}</url>`;
  });
  // Los certámenes salen de sus categorías: no tienen listado propio.
  if (e === 'competencias') {
    const certamenes = new Set(lista.map((c) => c?.certamen?._id).filter(Boolean));
    for (const id of certamenes) filas.push(`  <url><loc>${base}/certamenes/${id}</loc></url>`);
  }
  return enviar(res, 'urlset', filas, COMPLETO);
}

module.exports = async (req, res) => {
  const base = origen(req);
  const { parte } = req.query;
  if (!parte) return indice(res, base);
  if (parte === 'paginas') return enviar(res, 'urlset', FIJAS.map((p) => `  <url><loc>${base}${p}</loc></url>`), COMPLETO);
  if (SIMPLES.includes(parte)) return fichas(res, base, parte, 1);

  const [, e, n] = /^(jugadores|partidos)-([1-9]\d{0,3})$/.exec(parte) || [];
  return e ? fichas(res, base, e, Number(n)) : fallar(res, 404);
};
