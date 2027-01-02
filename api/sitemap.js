// sitemap.xml dinámico: rutas fijas + cada equipo, jugador, competencia, partido, organización y sede.
const { getJson, origen, esLoD } = require('./_comun');

const FIJAS = ['/', '/competencias', '/partidos', '/equipos', '/jugadores', '/ranking', '/como-se-juega', '/reglamento', '/reglas-dodgeball', '/privacidad', '/en/privacy', '/mundial-2026', '/en/world-championship-2026', '/quiero-jugar', '/sedes', '/empezar', '/lod', '/tv', '/minijuegos'];
const ENTIDADES = ['competencias', 'equipos', 'jugadores', 'partidos', 'organizaciones', 'sedes'];

// Sólo los partidos jugados o por jugarse: el resto lleva noindex (ver _fichas.js).
const FILTRO = { partidos: '&confiables=true' };

const items = (r) => (Array.isArray(r) ? r : r?.items || r?.data || []);

// La API corta en limit=1000 (partidos ya pasa los 2000): seguir pidiendo páginas mientras haya.
async function todas(e) {
  const primera = await getJson(`/${e}?limit=1000&page=1${FILTRO[e] || ''}`, 25000);
  if (!primera || Array.isArray(primera) || !(primera.pages > 1)) return primera;
  const resto = await Promise.all(
    Array.from({ length: primera.pages - 1 }, (_, i) => getJson(`/${e}?limit=1000&page=${i + 2}${FILTRO[e] || ''}`, 25000)));
  if (resto.some((r) => !r)) return null;
  return [...items(primera), ...resto.flatMap(items)];
}

module.exports = async (req, res) => {
  const base = origen(req);
  const listas = await Promise.all(ENTIDADES.map(todas));

  const urls = FIJAS.map((p) => `  <url><loc>${base}${p}</loc></url>`);
  ENTIDADES.forEach((e, i) => {
    for (const it of items(listas[i])) {
      if (!it?._id || esLoD(it)) continue;
      const lastmod = it.updatedAt ? `<lastmod>${String(it.updatedAt).slice(0, 10)}</lastmod>` : '';
      urls.push(`  <url><loc>${base}/${e}/${it._id}</loc>${lastmod}</url>`);
    }
  });

  // Los certámenes salen de sus categorías: no tienen listado propio.
  const certamenes = new Set(items(listas[0]).map((c) => c?.certamen?._id).filter(Boolean));
  for (const id of certamenes) urls.push(`  <url><loc>${base}/certamenes/${id}</loc></url>`);

  const completo = listas.every(Boolean);
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  // Si Render no respondió, cache corto para reintentar pronto en vez de fijar un sitemap incompleto.
  res.setHeader('Cache-Control', completo ? 'public, s-maxage=21600, stale-while-revalidate=86400' : 'public, s-maxage=300');
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
};
