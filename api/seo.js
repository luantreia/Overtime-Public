// Dynamic rendering para bots (buscadores y vistas previas de WhatsApp/Twitter/Discord...).
// vercel.json manda acá las páginas de detalle SOLO cuando el user-agent es un bot; los usuarios
// reciben la SPA normal. Devuelve el mismo index.html con título, meta, JSON-LD y contenido real
// del equipo/jugador/etc., para que no dependa de ejecutar JavaScript.
const { getJson, pedir, origen } = require('./_comun');
const { FICHAS, esc, sinLoD, seccionesPartidos } = require('./_fichas');

const resumir = (t, max = 160) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  return s.length <= max ? s : s.slice(0, s.lastIndexOf(' ', max - 1)) + '…';
};

// Cada tipo: endpoint de la API y cómo convertir la respuesta en meta.
// Mantener alineado con usePageTitle en las páginas de detalle de src/features.
const TIPOS = {
  equipos: (e) => ({
    titulo: e.nombre,
    descripcion: e.descripcion || `${e.nombre}: equipo de dodgeball${e.pais ? ` de ${e.pais}` : ''}. Plantel, partidos, resultados y estadísticas.`,
    imagen: e.escudo || e.foto,
    jsonLd: {
      '@type': 'SportsTeam', name: e.nombre, sport: 'Dodgeball', logo: e.escudo,
      url: e.sitioWeb || undefined, sameAs: Object.values(e.redesSociales || {}).filter(Boolean),
    },
  }),
  jugadores: (j) => ({
    titulo: j.nombre,
    descripcion: `${j.nombre}${j.alias ? ` (${j.alias})` : ''}: jugador de dodgeball${j.nacionalidad ? ` de ${j.nacionalidad}` : ''}. Equipos, partidos y estadísticas individuales.`,
    imagen: j.foto,
    jsonLd: { '@type': 'Person', name: j.nombre, alternateName: j.alias || undefined, nationality: j.nacionalidad || undefined, image: j.foto },
  }),
  competencias: (c) => ({
    titulo: c.nombre,
    descripcion: c.descripcion ||
      `${c.nombre}: ${c.tipo || 'competencia'} de dodgeball ${c.modalidad || ''} ${c.categoria || ''}${c.organizacion?.nombre ? ` organizado por ${c.organizacion.nombre}` : ''}. Fixture, resultados, posiciones y estadísticas.`,
    imagen: c.foto,
    jsonLd: {
      '@type': 'SportsEvent', name: c.nombre, sport: 'Dodgeball', startDate: c.fechaInicio, endDate: c.fechaFin, image: c.foto,
      organizer: c.organizacion?.nombre ? { '@type': 'Organization', name: c.organizacion.nombre } : undefined,
    },
  }),
  certamenes: (c) => ({
    titulo: c.nombre,
    descripcion: c.descripcion ||
      `${c.nombre}: dodgeball${c.organizacion?.nombre ? ` organizado por ${c.organizacion.nombre}` : ''}. Todas las categorías, ediciones y campeones.`,
    imagen: c.foto || c.organizacion?.logo,
    jsonLd: { '@type': 'EventSeries', name: c.nombre, organizer: c.organizacion?.nombre ? { '@type': 'Organization', name: c.organizacion.nombre } : undefined },
  }),
  partidos: (p) => {
    const local = p.equipoLocal?.nombre;
    const visitante = p.equipoVisitante?.nombre;
    const titulo = p.nombre || (local && visitante ? `${local} vs ${visitante}` : 'Partido');
    return {
      titulo,
      descripcion: p.estado === 'finalizado'
        ? `${local || 'Local'} ${p.marcadorLocal ?? 0} - ${p.marcadorVisitante ?? 0} ${visitante || 'Visitante'}: resultado, sets y estadísticas del partido de dodgeball.`
        : `${titulo}: partido de dodgeball. Horario, resultado en vivo y estadísticas.`,
      imagen: p.equipoLocal?.escudo,
      jsonLd: {
        '@type': 'SportsEvent', name: titulo, sport: 'Dodgeball', startDate: p.fecha,
        homeTeam: local ? { '@type': 'SportsTeam', name: local } : undefined,
        awayTeam: visitante ? { '@type': 'SportsTeam', name: visitante } : undefined,
      },
    };
  },
  organizaciones: (o) => ({
    titulo: o.nombre,
    descripcion: o.descripcion || `${o.nombre}: organización de dodgeball. Ligas, torneos y competencias que organiza.`,
    imagen: o.logo,
    jsonLd: { '@type': 'SportsOrganization', name: o.nombre, sport: 'Dodgeball', logo: o.logo, url: o.sitioWeb || undefined },
  }),
  sedes: (s) => ({
    titulo: s.nombre,
    descripcion: `${s.nombre}: sede de dodgeball${s.direccion ? ` en ${s.direccion}` : ''}. Partidos, actividades y eventos en esta sede.`,
    jsonLd: { '@type': 'SportsActivityLocation', name: s.nombre, address: s.direccion || undefined },
  }),
};

// Listados para bots: HTML con un link por entidad, así el buscador ve (y sigue) el contenido real.
const LISTADOS = {
  equipos: {
    titulo: 'Equipos de dodgeball',
    descripcion: (n) => `${n} equipos de dodgeball registrados en Overtime: clubes y selecciones con plantel, partidos y estadísticas.`,
    item: (e) => [e.nombre, [e.esSeleccionNacional ? 'Selección nacional' : e.tipo === 'club' ? 'Club' : e.tipo, e.pais].filter(Boolean).join(' · ')],
  },
  competencias: {
    titulo: 'Competencias de dodgeball',
    descripcion: (n) => `${n} ligas y torneos de dodgeball en Overtime: fixture, resultados, posiciones y estadísticas.`,
    item: (c) => [c.nombre, [c.modalidad, c.categoria, c.organizacion?.nombre].filter(Boolean).join(' · ')],
  },
  jugadores: {
    titulo: 'Jugadores de dodgeball',
    descripcion: (n) => `${n} jugadores de dodgeball en Overtime: equipos, partidos y estadísticas individuales.`,
    item: (j) => [j.nombre + (j.alias ? ` (${j.alias})` : ''), j.nacionalidad || ''],
  },
  sedes: {
    titulo: 'Dónde se juega',
    h1: 'Dónde jugar al dodgeball',
    descripcion: (n) => `Dónde jugar al dodgeball: ${n} sedes con dirección, actividades y partidos.`,
    item: (s) => [s.nombre, s.direccion || ''],
  },
};

// Páginas estáticas: no dependen de la API, solo necesitan título/descripción/h1 propios para que
// el buscador no las vea como copias de la home. Mantener alineado con su usePageTitle.
const ESTATICAS = {
  'como-se-juega': {
    titulo: 'Cómo se juega al dodgeball: reglas básicas',
    h1: '¿Cómo se juega al dodgeball?',
    descripcion: 'Cómo se juega al dodgeball, explicado en jugadas animadas: cantidad de jugadores, pelotas, cancha, eliminaciones, atrapadas y cómo se gana un set, en foam y cloth.',
    cuerpo: '<p>Dos equipos se enfrentan en una cancha dividida al medio. El objetivo es eliminar a todos los rivales: '
      + 'un jugador queda afuera si una pelota lanzada lo toca sin rebotar antes, y si un rival atrapa su tiro, el que lanzó queda eliminado '
      + 'y un compañero del que atrapó vuelve a entrar. Gana el set el equipo que elimina a todos los rivales o tiene más jugadores en cancha al terminar el tiempo.</p>'
      + '<h2>Foam y cloth</h2><p>Hay dos formatos: foam, con pelotas de espuma, y cloth, con pelotas recubiertas de tela. '
      + 'Cambian la cantidad de pelotas, las líneas de la cancha y la forma de sumar puntos.</p>'
      + '<p><a href="/reglamento">Ver el reglamento oficial completo</a></p>',
    jsonLd: { '@type': 'WebPage' },
  },
  reglamento: {
    titulo: 'Reglamento oficial de dodgeball (foam y cloth)',
    h1: 'Reglamento de dodgeball',
    descripcion: 'Reglamento oficial de dodgeball WDBF 2026 en foam y cloth: reglas de juego, faltas, sets y arbitraje. Para leer online o descargar en PDF.',
    cuerpo: '<p>Reglamento oficial de la WDBF (World Dodgeball Federation), edición 2026, en sus dos formatos.</p>'
      + '<ul><li><a href="/reglamentos/WDBF-Foam-Rules-2026.pdf">Reglamento Foam 2026 (PDF)</a></li>'
      + '<li><a href="/reglamentos/WDBF-Cloth-Rules-2026.pdf">Reglamento Cloth 2026 (PDF)</a></li></ul>'
      + '<p><a href="/como-se-juega">¿Primera vez? Mirá cómo se juega</a></p>',
    jsonLd: { '@type': 'WebPage' },
  },
  'quiero-jugar': {
    titulo: 'Quiero jugar al dodgeball',
    h1: 'Quiero jugar al dodgeball',
    descripcion: 'Empezá a jugar al dodgeball aunque nunca hayas jugado: dejá tu WhatsApp y te conectamos con un lugar cerca tuyo. Sin crear cuenta.',
    cuerpo: '<p>No hace falta saber jugar ni tener equipo. Dejás tu nombre, tu WhatsApp y tu zona, y te escribimos para contarte dónde y cuándo podés jugar.</p>'
      + '<p><a href="/sedes">Ver dónde se juega</a> · <a href="/como-se-juega">Cómo se juega</a></p>',
    jsonLd: { '@type': 'WebPage' },
  },
  empezar: {
    titulo: 'Cómo empezar en Overtime',
    h1: 'Cómo empezar en Overtime',
    descripcion: 'Guía para empezar en Overtime según tu rol: fan, jugador, DT, organizador o planillero, con los pasos y el link directo a cada app.',
    cuerpo: '<p><a href="/quiero-jugar">Quiero jugar</a> · <a href="/competencias">Competencias</a> · <a href="/equipos">Equipos</a></p>',
    jsonLd: { '@type': 'WebPage' },
  },
  lod: {
    titulo: 'League of Dodgeball',
    h1: 'League of Dodgeball',
    descripcion: 'League of Dodgeball: partidos abiertos, lobbies y ranking competitivo de dodgeball.',
    cuerpo: '<p><a href="/ranking">Ver el ranking ELO</a> · <a href="/sedes">Dónde se juega</a></p>',
    jsonLd: { '@type': 'WebPage' },
  },
};

// Mantener alineado con src/features/minijuegos/registry.ts.
const JUEGOS = [
  ['dodgeball', 'Dodgeball 2D', 'Vos y dos compañeros IA contra un equipo rival. 1 partido, 90 segundos.'],
  ['no-te-quemes', 'No Te Quemes', 'Esquivá pelotazos en 3 carriles. ¿Cuánto aguantás?'],
  ['cabezones', 'Cabezones Quemados', '1 vs 1 de costado con físicas de verdad: saltá, tirá con efecto estilo honda y atajá.'],
  ['punteria', 'Puntería 3D', 'Cancha en 3D con física real: tirá con efecto a los aros antes de que se acabe el tiempo.'],
  ['manos-de-guante', 'Manos de Guante', 'Atajá al vuelo en la ventana justa. Ojo: las que ya picaron no se atajan, se dejan pasar.'],
  ['muralla', 'Muralla', 'Bloqueá tiro tras tiro… hasta que el árbitro canta No-Blocking y bloquear pasa a eliminarte.'],
  ['la-arrancada', 'La Arrancada', 'Robá pelotas del medio y volvé a cruzar tu línea de activación antes de que te peguen.'],
  ['junta-pelotas', 'Junta Pelotas', 'Sos el shagger: juntá lo que sale, devolvelo detrás de tu línea y no dejes al equipo sin pelotas.'],
];
ESTATICAS.minijuegos = {
  titulo: 'Minijuegos',
  h1: 'Minijuegos de dodgeball',
  descripcion: 'Minijuegos de dodgeball para jugar en el navegador.',
  cuerpo: `<ul>${JUEGOS.map(([slug, nombre, texto]) => `<li><a href="/minijuegos/${slug}">${esc(nombre)}</a> — ${esc(texto)}</li>`).join('')}</ul>`,
  jsonLd: { '@type': 'WebPage' },
};
for (const [slug, nombre, texto] of JUEGOS) {
  ESTATICAS[`minijuegos/${slug}`] = {
    titulo: nombre, h1: nombre, descripcion: `${nombre}, minijuego de dodgeball para jugar gratis en el navegador. ${texto}`,
    cuerpo: '<p><a href="/minijuegos">Más minijuegos de dodgeball</a></p>', jsonLd: { '@type': 'VideoGame' },
  };
}

Object.assign(ESTATICAS, require('./_paginas'));

function estatica(res, tipo, base, html) {
  const e = ESTATICAS[tipo];
  if (e.idioma) html = html.replace(/<html lang="[^"]*"/, `<html lang="${e.idioma}"`);
  if (e.alternativas) {
    const enlaces = Object.entries(e.alternativas).map(([lang, ruta]) => `<link rel="alternate" hreflang="${lang}" href="${esc(base + ruta)}" />`).join('');
    html = html.replace('</head>', `${enlaces}</head>`);
  }
  html = aplicarMeta(html, `${e.titulo} | Overtime Dodgeball`, e.descripcion, `${base}/${tipo}`, { ...e.jsonLd, name: e.titulo });
  html = html.replace(/<main([^>]*)>[\s\S]*?<\/main>/,
    (_, attrs) => `<main${attrs}><h1>${esc(e.h1)}</h1><p>${esc(e.descripcion)}</p>${e.cuerpo}<p><a href="/">Overtime Dodgeball</a></p></main>`);
  enviar(res, html, true);
}

const items = (r) => (Array.isArray(r) ? r : r?.items || r?.data || []);

function setMeta(html, attr, key, value) {
  const re = new RegExp(`<meta ${attr}="${key}" content="[^"]*"\\s*/?>`);
  const tag = `<meta ${attr}="${key}" content="${esc(value)}" />`;
  return re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`);
}

module.exports = async (req, res) => {
  const { tipo, id } = req.query;
  const base = origen(req);
  const htmlRes = await fetch(`${base}/index.html`);
  let html = await htmlRes.text();

  if (tipo === 'tv') return tv(req, res, base, html);
  const ruta = id ? `${tipo}/${id}` : tipo;
  if (Object.hasOwn(ESTATICAS, ruta)) return estatica(res, ruta, base, html);
  if (!id && tipo === 'partidos') return listadoPartidos(req, res, base, html);
  if (!id && tipo === 'ranking') return ranking(res, base, html);
  if (!id && Object.hasOwn(LISTADOS, tipo)) return listado(req, res, tipo, base, html);

  const armar = Object.hasOwn(TIPOS, tipo) ? TIPOS[tipo] : null;
  if (!armar || !/^[a-f0-9]{24}$/i.test(String(id))) return noExiste(res, html);
  const { estado, dato } = await pedir(`/${tipo}/${id}`, 10000);
  if (estado === 404 || estado === 410) return noExiste(res, html);
  if (!dato) return sinRespuesta(req, res, html);

  const m = armar(dato);
  const ficha = await FICHAS[tipo](dato, String(id));
  html = aplicarMeta(html, `${ficha.tituloLargo || m.titulo} | Overtime Dodgeball`, resumir(m.descripcion), `${base}/${tipo}/${id}`, m.jsonLd);
  if (m.imagen) {
    html = setMeta(html, 'property', 'og:image', m.imagen);
    html = setMeta(html, 'name', 'twitter:image', m.imagen);
  }
  // Sin todos los datos no se sabe si está vacía: ante la duda, se deja indexar.
  if (!ficha.indexar && !ficha.incompleto) html = setMeta(html, 'name', 'robots', 'noindex, follow');
  const [volver, texto] = ['certamenes', 'organizaciones'].includes(tipo) ? ['competencias', 'competencias'] : [tipo, tipo];
  html = conMain(html, `<h1>${esc(m.titulo)}</h1><p>${esc(m.descripcion)}</p>${ficha.cuerpo}`
    + `<p><a href="/${volver}">Ver más ${texto}</a> · <a href="/">Overtime Dodgeball</a></p>`);
  enviar(res, html, !ficha.incompleto);
};

// Con función: los nombres pueden traer "$&" y similares, que replace interpretaría.
const conMain = (html, contenido) => html.replace(/<main([^>]*)>[\s\S]*?<\/main>/, (_, attrs) => `<main${attrs}>${contenido}</main>`);

function noExiste(res, html) {
  html = html.replace(/<title>[^<]*<\/title>/, '<title>Página no encontrada | Overtime Dodgeball</title>').replace(/<link rel="canonical"[^>]*>/, '');
  html = setMeta(html, 'name', 'robots', 'noindex');
  html = conMain(html, '<h1>Página no encontrada</h1><p><a href="/">Overtime Dodgeball</a></p>');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300');
  res.status(404).send(html);
}

// La API no contestó. Al buscador se le pide que vuelva (503): con un 200 guardaría la ficha como copia
// de la portada. WhatsApp y demás vistas previas reciben la genérica, que es mejor que nada.
function sinRespuesta(req, res, html) {
  const buscador = /googlebot|google-inspectiontool|bingbot|applebot|duckduckbot|yandex|baiduspider/i.test(req.headers['user-agent'] || '');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (buscador) res.setHeader('Retry-After', '600');
  res.status(buscador ? 503 : 200).send(html);
}

function enviar(res, html, ok) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // Cache en el CDN de Vercel: los bots no esperan a Render en cada visita.
  res.setHeader('Cache-Control', ok ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'public, s-maxage=60');
  res.status(200).send(html);
}

async function listadoPartidos(req, res, base, html) {
  const r = await getJson('/partidos?confiables=true&limit=200', 10000);
  if (!r) return sinRespuesta(req, res, html);
  const descripcion = 'Partidos de dodgeball: próximos encuentros, resultados en vivo y marcadores finales de ligas y torneos.';
  html = aplicarMeta(html, 'Partidos | Overtime Dodgeball', descripcion, `${base}/partidos`, { '@type': 'CollectionPage', name: 'Partidos de dodgeball' });
  html = conMain(html, `<h1>Partidos de dodgeball</h1><p>${descripcion}</p>${seccionesPartidos(sinLoD(r, 100))}<p><a href="/competencias">Competencias</a> · <a href="/">Overtime Dodgeball</a></p>`);
  enviar(res, html, true);
}

function aplicarMeta(html, titulo, descripcion, url, jsonLd) {
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(titulo)}</title>`);
  html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${esc(url)}" />`);
  html = setMeta(html, 'name', 'description', descripcion);
  html = setMeta(html, 'property', 'og:title', titulo);
  html = setMeta(html, 'property', 'og:description', descripcion);
  html = setMeta(html, 'property', 'og:url', url);
  html = setMeta(html, 'name', 'twitter:title', titulo);
  html = setMeta(html, 'name', 'twitter:description', descripcion);
  const ld = JSON.stringify({ '@context': 'https://schema.org', ...jsonLd, url }).replace(/</g, '\\u003c');
  return html.replace('</head>', `    <script type="application/ld+json">${ld}</script>\n  </head>`);
}

// /ranking para bots: mismas tablas que RankingGlobalPage (categoría Libre, la que abre por defecto).
const RANKING_MODALIDADES = ['Foam', 'Cloth'];
const RANKING_TOP = 50;

async function ranking(res, base, html) {
  const tablas = await Promise.all(RANKING_MODALIDADES.map(async (modalidad) => ({
    modalidad,
    filas: items(await getJson(`/ranked/leaderboard?modalidad=${modalidad}&categoria=Libre&minMatches=1&limit=${RANKING_TOP}`))
      .filter((f) => f?.playerId && f.playerName),
  })));
  const hayDatos = tablas.some((t) => t.filas.length);
  const h1 = 'Ranking ELO de dodgeball';
  const descripcion = 'Ranking ELO de jugadores de dodgeball en foam y cloth: rating, partidos jugados, victorias y derrotas según los partidos rankeados.';

  html = aplicarMeta(html, `${h1} | Overtime Dodgeball`, descripcion, `${base}/ranking`, {
    '@type': 'CollectionPage', name: h1,
    hasPart: tablas.filter((t) => t.filas.length).map((t) => ({
      '@type': 'ItemList', name: `Ranking ${t.modalidad}`, numberOfItems: t.filas.length,
      itemListElement: t.filas.map((f, i) => ({ '@type': 'ListItem', position: i + 1, name: f.playerName, url: `${base}/jugadores/${f.playerId}` })),
    })),
  });

  const num = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)) : '—');
  const secciones = tablas.map(({ modalidad, filas }) => {
    if (!filas.length) return `<h2>Ranking ${modalidad}</h2><p>Todavía no hay jugadores rankeados en ${modalidad}.</p>`;
    const trs = filas.map((f, i) =>
      `<tr><td>${i + 1}</td><td><a href="/jugadores/${esc(f.playerId)}">${esc(f.playerName)}</a></td>` +
      `<td>${num(f.rating)}</td><td>${num(f.matchesPlayed)}</td><td>${num(f.wins ?? 0)}-${num(f.draws ?? 0)}-${num(f.losses ?? 0)}</td></tr>`).join('');
    return `<h2>Ranking ${modalidad}</h2><table><caption>Top ${filas.length} ${modalidad}, categoría libre</caption>` +
      `<thead><tr><th scope="col">Pos.</th><th scope="col">Jugador</th><th scope="col">ELO</th><th scope="col">PJ</th><th scope="col">V-E-D</th></tr></thead><tbody>${trs}</tbody></table>`;
  }).join('');

  html = html.replace(/<main([^>]*)>[\s\S]*?<\/main>/,
    `<main$1><h1>${h1}</h1><p>${descripcion} Cada partido rankeado suma o resta puntos según el rating del rival; el ranking se separa por modalidad y categoría.</p>` +
    `${secciones}<p><a href="/jugadores">Jugadores</a> · <a href="/competencias">Competencias</a> · <a href="/">Overtime Dodgeball</a></p></main>`);

  // Sin datos (Render dormido) igual mandamos h1/canonical propios, con cache corto para reintentar.
  enviar(res, html, hayDatos);
}

async function listado(req, res, tipo, base, html) {
  const L = LISTADOS[tipo];
  // La API corta en 1000 por página y jugadores ya los pasa.
  const primera = await getJson(`/${tipo}?limit=1000&page=1`, 10000);
  if (!primera) return sinRespuesta(req, res, html);
  const resto = await Promise.all(Array.from({ length: Math.max(0, (primera.pages || 1) - 1) },
    (_, i) => getJson(`/${tipo}?limit=1000&page=${i + 2}`, 10000)));
  const lista = [primera, ...resto].flatMap(items).filter((x) => x?._id && x.nombre)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  if (lista.length) {
    const titulo = `${L.titulo} | Overtime Dodgeball`;
    const url = `${base}/${tipo}`;
    html = aplicarMeta(html, titulo, L.descripcion(lista.length), url, {
      '@type': 'CollectionPage', name: L.titulo,
      mainEntity: { '@type': 'ItemList', numberOfItems: lista.length,
        itemListElement: lista.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.nombre, url: `${base}/${tipo}/${x._id}` })) },
    });
    const lis = lista.map((x) => {
      const [nombre, detalle] = L.item(x);
      return `<li><a href="/${tipo}/${x._id}">${esc(nombre)}</a>${detalle ? ` — ${esc(detalle)}` : ''}</li>`;
    }).join('');
    html = html.replace(/<main([^>]*)>[\s\S]*?<\/main>/,
      `<main$1><h1>${esc(L.h1 || L.titulo)}</h1><p>${esc(L.descripcion(lista.length))}</p><ul>${lis}</ul><p><a href="/">Overtime Dodgeball</a></p></main>`);
  }
  enviar(res, html, lista.length > 0 && !resto.includes(null));
}

// /tv y /tv?ver=<partidoId> para bots: la vista previa del link que arma el botón Compartir de
// Overtime TV. Con partido, la imagen es la miniatura de YouTube (más vistosa que el escudo).
const youtubeId = (url) =>
  String(url || "").match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/)?.[1] || null;

async function tv(req, res, base, html) {
  const ver = String(req.query.ver || '');
  const p = /^[a-f0-9]{24}$/i.test(ver) ? await getJson(`/partidos/${ver}`) : null;

  if (!p) {
    const descripcion = 'Overtime TV: partidos de dodgeball las 24 horas, con un canal por liga. Entrá y mirá lo que está en el aire.';
    html = aplicarMeta(html, 'Overtime TV | Overtime Dodgeball', descripcion, `${base}/tv`, { '@type': 'WebPage', name: 'Overtime TV' });
    html = html.replace(/<main([^>]*)>[\s\S]*?<\/main>/, `<main$1><h1>Overtime TV</h1><p>${esc(descripcion)}</p><p><a href="/">Overtime Dodgeball</a></p></main>`);
    return enviar(res, html, !ver);
  }

  const local = p.equipoLocal?.nombre || 'Local';
  const visitante = p.equipoVisitante?.nombre || 'Visitante';
  const competencia = typeof p.competencia === 'object' ? p.competencia?.nombre : '';
  const titulo = `${local} vs ${visitante} en Overtime TV`;
  // Sin resultado en la descripción: la TV oculta el marcador para no spoilear.
  const descripcion = resumir(`Mirá el partido completo de dodgeball${competencia ? ` de la ${competencia}` : ''}. Sin spoilers: el resultado está oculto hasta que lo quieras ver.`);
  const url = `${base}/tv?ver=${p._id}`;
  const vid = youtubeId(p.videoUrl);
  const imagen = vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : p.equipoLocal?.escudo;

  html = aplicarMeta(html, titulo, descripcion, url, {
    '@type': 'VideoObject', name: `${local} vs ${visitante}`, description: descripcion,
    thumbnailUrl: imagen, uploadDate: p.fecha, embedUrl: vid ? `https://www.youtube.com/embed/${vid}` : undefined,
  });
  if (imagen) {
    html = setMeta(html, 'property', 'og:image', imagen);
    html = setMeta(html, 'name', 'twitter:image', imagen);
  }
  html = setMeta(html, 'property', 'og:type', 'video.other');
  html = setMeta(html, 'name', 'twitter:card', 'summary_large_image');
  html = html.replace(/<main([^>]*)>[\s\S]*?<\/main>/,
    `<main$1><h1>${esc(`${local} vs ${visitante}`)}</h1><p>${esc(descripcion)}</p>` +
    `<p><a href="/partidos/${esc(p._id)}">Ficha del partido</a> · <a href="/tv">Overtime TV</a></p></main>`);
  enviar(res, html, true);
}
