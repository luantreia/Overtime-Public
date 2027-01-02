// Foto compacta del Mundial 2026 para /mundial-2026 y su versión para buscadores. Sólo lee la API.
// Si se corrige un resultado, volver a correr: node scripts/generarMundial2026.mjs
import { writeFileSync } from 'node:fs';

const API = process.env.SEO_API_URL || 'https://overtime-ddyl.onrender.com/api';
const CERTAMEN = '6b34b0c61edc8cf8cd4e4fc0';
const EDICION = /2026/;
const get = async (ruta) => {
  const r = await fetch(API + ruta, { signal: AbortSignal.timeout(50000) });
  if (!r.ok) throw new Error(`${r.status} ${ruta}`);
  return r.json();
};
const ORDEN = ['Foam Masculino', 'Foam Femenino', 'Foam Mixto', 'Cloth Masculino', 'Cloth Femenino', 'Cloth Mixto'];
const certamen = await get(`/certamenes/${CERTAMEN}`);
const equipos = {};
const ref = (e) => { equipos[e._id] = e.nombre; return e._id; };

const categorias = await Promise.all(certamen.categorias.map(async (c) => {
  const temporadas = (await get(`/temporadas?competencia=${c._id}`)).sort((a, b) => new Date(a.fechaInicio) - new Date(b.fechaInicio));
  const actual = temporadas.find((t) => EDICION.test(t.nombre));
  const fases = await get(`/fases?temporada=${actual._id}`);
  const { items, total } = await get(`/partidos?temporadaId=${actual._id}&limit=1000`);
  if (items.length !== total) throw new Error(`Faltan partidos en ${c.nombre}`);
  const grupos = await Promise.all(fases.filter((f) => f.tipo === 'grupo').map((f) => get(`/fases/${f._id}/tabla`)));
  return {
    id: c._id, modalidad: c.modalidad, categoria: c.categoria, partidos: total,
    fechas: [...new Set(items.map((p) => p.fecha.slice(0, 10)))].sort(),
    selecciones: new Set(items.flatMap((p) => [p.equipoLocal._id, p.equipoVisitante._id])).size,
    campeon: actual.ganador,
    historial: temporadas.filter((t) => t.ganador && t.estado === 'finalizada').map((t) => ({ edicion: t.nombre, anio: t.fechaInicio.slice(0, 4), campeon: t.ganador })),
    llave: items.filter((p) => /^play/i.test(p.fase?.nombre || '')).sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
      .map((p) => ({ id: p._id, etapa: p.etapa, local: ref(p.equipoLocal), visitante: ref(p.equipoVisitante), ml: p.marcadorLocal, mv: p.marcadorVisitante })),
    tabla: grupos.flatMap((g) => g.posiciones).filter((f) => f.equipo).map((f) => ({
      grupo: f.grupo, pos: f.posicion, equipo: ref(f.equipo), pj: f.partidosJugados, g: f.partidosGanados, e: f.partidosEmpatados, p: f.partidosPerdidos, pts: f.puntos, dif: f.diferenciaPuntos,
    })),
  };
}));
for (const id of new Set(categorias.flatMap((c) => c.historial.map((h) => h.campeon)))) equipos[id] ??= (await get(`/equipos/${id}`)).nombre;
categorias.sort((a, b) => ORDEN.indexOf(`${a.modalidad} ${a.categoria}`) - ORDEN.indexOf(`${b.modalidad} ${b.categoria}`));
writeFileSync(new URL('../src/features/mundial/data/mundial2026.json', import.meta.url), `${JSON.stringify({ certamen: CERTAMEN, equipos, categorias })}\n`);
