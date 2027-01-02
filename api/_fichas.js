// Contenido de cada ficha para bots: lo mismo que ve una persona (plantel, resultados, tablas), en HTML
// simple y enlazado. Cada función devuelve { cuerpo, indexar, tituloLargo? }. indexar=false: ficha casi vacía.
// Si falta un dato secundario se omite la sección; `incompleto` evita guardarla mucho tiempo en caché.
const { getJson, esLoD } = require('./_comun');

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const items = (r) => (Array.isArray(r) ? r : r?.items || r?.data || []);
const idDe = (x) => String(x?._id ?? x ?? '');
const ESPERA = 8000;

const enlace = (tipo, x, texto) => (x?._id && (texto || x.nombre) ? `<a href="/${tipo}/${esc(x._id)}">${esc(texto || x.nombre)}</a>` : esc(texto || x?.nombre || ''));
const lista = (filas) => `<ul>${filas.map((f) => `<li>${f}</li>`).join('')}</ul>`;
const seccion = (titulo, filas) => (filas.length ? `<h2>${esc(titulo)}</h2>${lista(filas)}` : '');

const fecha = (f) => {
  const d = new Date(f || NaN);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' });
};
const fechaPartido = (p) => (p.fechaConfirmada === false || /a confirmar/i.test(p.jornada || '') ? '' : fecha(p.fecha));

const filaPartido = (p) => {
  const local = p.equipoLocal?.nombre || 'Local';
  const visitante = p.equipoVisitante?.nombre || 'Visitante';
  const texto = p.estado === 'finalizado' ? `${local} ${p.marcadorLocal ?? 0} - ${p.marcadorVisitante ?? 0} ${visitante}` : `${local} vs ${visitante}`;
  return [enlace('partidos', p, texto), esc(p.competencia?.nombre || ''), esc(fechaPartido(p))].filter(Boolean).join(' · ');
};

function seccionesPartidos(lista) {
  const proximos = lista.filter((p) => p.estado === 'programado').sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
  return seccion('Próximos partidos', proximos.map(filaPartido))
    + seccion('Últimos resultados', lista.filter((p) => p.estado === 'finalizado').map(filaPartido));
}

const partidosDe = (filtro, limit = 30) => getJson(`/partidos?${filtro}&confiables=true&limit=${limit}`, ESPERA);
const sinLoD = (r, max = 30) => items(r).filter((p) => !esLoD(p)).slice(0, max);
const vigentes = (r) => items(r).filter((x) => x.estado === 'aceptado' && (x.vigencia ?? 'vigente') === 'vigente');
const unicos = (xs) => [...new Map(xs.filter((x) => x?._id).map((x) => [idDe(x), x])).values()];

async function equipos(e, id) {
  const [rel, par, part, comps] = await Promise.all([
    getJson(`/jugador-equipo?equipo=${id}`, ESPERA), partidosDe(`equipo=${id}`),
    getJson(`/participacion-temporada?equipo=${id}`, ESPERA), getJson('/competencias?limit=1000', ESPERA),
  ]);
  const nombres = new Map(items(comps).map((c) => [idDe(c), c]));
  const plantel = vigentes(rel).filter((r) => r.jugador?._id)
    .map((r) => enlace('jugadores', r.jugador) + (r.rol && r.rol !== 'jugador' ? ` (${esc(r.rol)})` : ''));
  const torneos = items(part).map((p) => p.temporada).filter((t) => t && nombres.has(idDe(t.competencia)))
    .map((t) => `${enlace('competencias', nombres.get(idDe(t.competencia)))} ${esc(t.nombre)}${t.estado === 'finalizada' && idDe(t.ganador) === id ? ' — Campeón' : ''}`);
  const partidos = items(par);
  return {
    cuerpo: seccion('Plantel', plantel) + seccionesPartidos(partidos) + seccion('Competencias', torneos),
    indexar: Boolean(e.descripcion || plantel.length || partidos.length || torneos.length),
    incompleto: [rel, par, part, comps].includes(null),
  };
}

async function jugadores(j, id) {
  const [rel, par] = await Promise.all([getJson(`/jugador-equipo?jugador=${id}`, ESPERA), partidosDe(`jugador=${id}`, 100)]);
  const partidos = items(par);
  const equiposDe = unicos(vigentes(rel).map((r) => r.equipo));
  const total = par?.total ?? partidos.length;
  return {
    cuerpo: seccion('Equipos', equiposDe.map((e) => enlace('equipos', e)))
      + (total ? `<p>${esc(j.nombre)} tiene ${total} ${total === 1 ? 'partido registrado' : 'partidos registrados'} en Overtime.</p>` : '')
      + seccionesPartidos(sinLoD(par)),
    // Sin partidos la ficha es sólo un nombre: no aporta a quien busca y expone a la persona.
    indexar: partidos.length > 0,
    incompleto: [rel, par].includes(null),
  };
}

const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0);

function tabla(t) {
  const bloques = new Map();
  for (const f of t?.posiciones || []) {
    if (!f.equipo?._id) continue;
    const clave = [f.division && `División ${f.division}`, f.grupo && `Grupo ${f.grupo}`].filter(Boolean).join(' · ');
    bloques.set(clave, [...(bloques.get(clave) || []), f]);
  }
  return [...bloques].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([clave, filas]) =>
    `<table><caption>${esc([t.fase?.nombre || 'Posiciones', clave, t.calculada === false && 'provisoria'].filter(Boolean).join(' · '))}</caption>`
    + '<thead><tr><th scope="col">Pos.</th><th scope="col">Equipo</th><th scope="col">Pts</th><th scope="col">PJ</th><th scope="col">G-E-P</th><th scope="col">Dif.</th></tr></thead><tbody>'
    + filas.map((f, i) => `<tr><td>${f.posicion ?? i + 1}</td><td>${enlace('equipos', f.equipo)}</td><td>${num(f.puntos)}</td><td>${num(f.partidosJugados)}</td>`
      + `<td>${num(f.partidosGanados)}-${num(f.partidosEmpatados)}-${num(f.partidosPerdidos)}</td><td>${num(f.diferenciaPuntos)}</td></tr>`).join('')
    + '</tbody></table>').join('');
}

async function competencias(c, id) {
  const [temps, par, eqs] = await Promise.all([
    getJson(`/temporadas?competencia=${id}`, ESPERA), partidosDe(`competencia=${id}`, 40), getJson('/equipos?limit=1000', ESPERA),
  ]);
  const temporadas = items(temps).sort((a, b) => new Date(b.fechaInicio || 0) - new Date(a.fechaInicio || 0));
  const actual = temporadas.find((t) => t.estado === 'en_curso') || temporadas[0];
  const fases = actual ? await getJson(`/fases?temporada=${actual._id}`, ESPERA) : [];
  const conTabla = items(fases).filter((f) => ['liga', 'grupo'].includes(f.tipo)).sort((a, b) => b.orden - a.orden).slice(0, 3);
  const tablas = await Promise.all(conTabla.map((f) => getJson(`/fases/${f._id}/tabla`, ESPERA)));
  const nombres = new Map(items(eqs).map((e) => [idDe(e), e]));
  const campeones = temporadas.filter((t) => t.estado === 'finalizada' && nombres.has(idDe(t.ganador)))
    .map((t) => `${esc(t.nombre)}: ${enlace('equipos', nombres.get(idDe(t.ganador)))}`);
  const posiciones = tablas.map(tabla).join('');
  return {
    cuerpo: (c.organizacion?._id ? `<p>Organiza ${enlace('organizaciones', c.organizacion)}.</p>` : '')
      + (posiciones ? `<h2>Tabla de posiciones ${esc(actual.nombre)}</h2>${posiciones}` : '')
      + seccion('Campeones', campeones) + seccionesPartidos(items(par)),
    indexar: true,
    incompleto: [temps, par, eqs, fases, ...tablas].includes(null),
  };
}

async function certamenes(c) {
  return {
    cuerpo: (c.organizacion?._id ? `<p>Organiza ${enlace('organizaciones', c.organizacion)}.</p>` : '')
      + seccion('Categorías', (c.categorias || []).map((x) => enlace('competencias', x)))
      + seccion('Ediciones', (c.ediciones || []).map((e) => esc(e.nombre))),
    indexar: true,
  };
}

async function partidos(p, id) {
  const [sets, jug] = await Promise.all([getJson(`/set-partido?partido=${id}`, ESPERA), getJson(`/jugador-partido?partido=${id}`, ESPERA)]);
  const local = p.equipoLocal?.nombre || 'Local';
  const visitante = p.equipoVisitante?.nombre || 'Visitante';
  const cerrados = items(sets).filter((s) => s.estadoSet === 'finalizado').sort((a, b) => a.numeroSet - b.numeroSet);
  const jugaron = vigentes(jug).filter((x) => x.jugador?._id && (x.rol ?? 'jugador') === 'jugador');
  const de = (equipo) => jugaron.filter((x) => idDe(x.equipo) === idDe(equipo)).map((x) => enlace('jugadores', x.jugador));
  const dia = fechaPartido(p);
  const datos = [
    p.competencia?._id && `Competencia: ${enlace('competencias', p.competencia)}`,
    p.fase?.nombre && `Fase: ${esc(p.fase.nombre)}`,
    dia && `Fecha: ${esc(dia)}`,
    p.sede?._id && `Sede: ${enlace('sedes', p.sede)}`,
    [p.modalidad, p.categoria].filter(Boolean).length && `Modalidad: ${esc([p.modalidad, p.categoria].filter(Boolean).join(' '))}`,
    /^https?:\/\//i.test(p.videoUrl || '') && `<a href="${esc(p.videoUrl)}">Ver el video del partido</a>`,
  ].filter(Boolean);
  const gana = { local, visitante, empate: 'empate' };
  const jugado = p.estado === 'finalizado' && (p.marcadorLocal > 0 || p.marcadorVisitante > 0 || cerrados.length > 0);
  const vigente = p.estado === 'en_juego' || (p.estado === 'programado' && dia && new Date(p.fecha) > Date.now() - 6 * 3600e3);
  return {
    // Dos equipos juegan muchas veces entre sí: sin torneo y fecha los títulos salen repetidos.
    tituloLargo: [`${local} vs ${visitante}`, p.competencia?.nombre, dia].filter(Boolean).join(' · '),
    cuerpo: `<p>${enlace('equipos', p.equipoLocal)} vs ${enlace('equipos', p.equipoVisitante)}</p>` + lista(datos)
      + seccion('Sets', cerrados.map((s) => `Set ${num(s.numeroSet)}: ${esc(gana[s.ganadorSet] || 'sin ganador cargado')}`))
      + seccion(`Jugaron en ${local}`, de(p.equipoLocal)) + seccion(`Jugaron en ${visitante}`, de(p.equipoVisitante)),
    indexar: !esLoD(p) && Boolean(jugado || vigente),
    incompleto: [sets, jug].includes(null),
  };
}

async function organizaciones(o, id) {
  const [comps, sedesTodas] = await Promise.all([getJson('/competencias?limit=1000', ESPERA), getJson('/sedes?limit=1000', ESPERA)]);
  const suyas = (xs) => items(xs).filter((x) => idDe(x.organizacion) === id);
  return {
    cuerpo: seccion('Competencias', suyas(comps).map((c) => enlace('competencias', c)))
      + seccion('Sedes', suyas(sedesTodas).map((s) => [enlace('sedes', s), esc(s.direccion || '')].filter(Boolean).join(' · '))),
    indexar: !o.oculta,
    incompleto: [comps, sedesTodas].includes(null),
  };
}

const DIAS = { lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles', jueves: 'Jueves', viernes: 'Viernes', sabado: 'Sábado', domingo: 'Domingo' };

async function sedes(s, id) {
  const [acts, par] = await Promise.all([getJson(`/actividades-recurrentes/publicas?sede=${id}`, ESPERA), partidosDe(`sede=${id}`, 100)]);
  return {
    cuerpo: (s.direccion ? `<p>Dirección: ${esc(s.direccion)}</p>` : '')
      + seccion('Actividades de todas las semanas', items(acts).filter((a) => a.activa !== false).map((a) =>
        esc([a.nombre, `${DIAS[a.diaSemana] || a.diaSemana || ''} ${a.horaInicio || ''}${a.horaFin ? ` a ${a.horaFin}` : ''}`.trim(), a.descripcion].filter(Boolean).join(' · '))))
      + `<p><a href="/quiero-jugar?sede=${esc(id)}">Quiero jugar acá</a></p>` + seccionesPartidos(sinLoD(par)),
    indexar: true,
    incompleto: [acts, par].includes(null),
  };
}

module.exports = { esc, sinLoD, seccionesPartidos, FICHAS: { equipos, jugadores, competencias, certamenes, partidos, organizaciones, sedes } };
