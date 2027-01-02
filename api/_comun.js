// Compartido por las funciones de Vercel de SEO. El "_" inicial evita que Vercel lo exponga como endpoint.

const API = process.env.SEO_API_URL || 'https://overtime-ddyl.onrender.com/api';

// Render (plan free) puede tardar en despertar: si no responde a tiempo, servimos el HTML genérico.
// Devuelve null ante cualquier falla. Para distinguir "no existe" de "no respondió", usar pedir().
const getJson = async (path, timeoutMs) => (await pedir(path, timeoutMs)).dato;

async function pedir(path, timeoutMs = 4000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(API + path, { signal: ctrl.signal });
    return { estado: r.status, dato: r.ok ? await r.json() : null };
  } catch {
    return { estado: 0, dato: null };
  } finally {
    clearTimeout(t);
  }
}

function origen(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

// Partidos de LoD: todos se llaman "Ranked Rojo vs Ranked Azul", así que no se ofrecen a los buscadores.
// Uno rankeado entre equipos reales sí.
const esLoD = (p) => Boolean(p?.isRanked) && /^Ranked /.test(p.equipoLocal?.nombre || '');

module.exports = { getJson, pedir, origen, esLoD };
