import datos from './data/mundial2026.json';
import textos from './data/textos.json';

export type Idioma = 'es' | 'en';
export type Categoria = (typeof datos.categorias)[number];
export type PartidoLlave = Categoria['llave'][number];

export const categorias: Categoria[] = datos.categorias;
export const TEXTOS = { es: textos.es, en: textos.en };
export const ETAPAS = ['final', 'tercer_puesto', 'semifinal', 'cuartos', 'octavos'] as const;

const equipos: Record<string, string> = datos.equipos;
const paises: Record<string, string[]> = textos.paises;

export const pais = (id: string, idioma: Idioma): string => {
  const nombre = equipos[id] ?? '';
  return paises[nombre]?.[idioma === 'es' ? 0 : 1] ?? nombre;
};
export const nombreCategoria = (c: Categoria, idioma: Idioma): string =>
  `${c.modalidad} ${TEXTOS[idioma][c.categoria as 'Masculino' | 'Femenino' | 'Mixto']}`;

const ganadorYPerdedor = (p: PartidoLlave) => (p.ml > p.mv ? [p.local, p.visitante] : [p.visitante, p.local]);

/** Campeón, subcampeón y tercero. */
export const podio = (c: Categoria): [string, string, string] => {
  const de = (etapa: string) => ganadorYPerdedor(c.llave.find((p) => p.etapa === etapa)!);
  return [c.campeon, de('final')[1], de('tercer_puesto')[0]];
};
export const grupos = (c: Categoria) =>
  [...new Set(c.tabla.map((f) => f.grupo))].sort().map((grupo) => ({
    grupo, filas: c.tabla.filter((f) => f.grupo === grupo).sort((a, b) => a.pos - b.pos),
  }));

export const introduccion = (idioma: Idioma): string => {
  const selecciones = new Set(categorias.flatMap((c) => [...c.tabla.map((f) => f.equipo), ...c.llave.flatMap((p) => [p.local, p.visitante])]));
  return TEXTOS[idioma].intro
    .replace('{partidos}', String(categorias.reduce((total, c) => total + c.partidos, 0)))
    .replace('{selecciones}', String(selecciones.size));
};
/** Año → campeón de cada categoría, del más nuevo al más viejo. */
export const historia = () =>
  [...new Set(categorias.flatMap((c) => c.historial.map((h) => h.anio)))].sort().reverse()
    .map((anio) => ({ anio, campeones: categorias.map((c) => c.historial.find((h) => h.anio === anio)?.campeon ?? null) }));
