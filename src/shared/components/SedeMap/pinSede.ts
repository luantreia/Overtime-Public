import L from 'leaflet';

/** Lo que hace falta de una sede para dibujar su pin. */
type Duenio = { nombre: string; logo?: string; escudo?: string } | string | null;
export type SedeConDuenio = { organizacion?: Duenio; equipo?: Duenio };

// "Club Social y Deportivo Moran" y "…Almafuerte" serían los dos "CS": lo que distingue es el resto.
const GENERICAS = /^(club|social|deportivo|atl[eé]tico|asociaci[oó]n|dodgeball|de|del|la|las|los|el|y)$/i;
const iniciales = (nombre: string) => {
  const palabras = nombre.split(/\s+/).filter(Boolean);
  const propias = palabras.filter((p) => !GENERICAS.test(p));
  const usar = propias.length ? propias : palabras;
  return (usar.length > 1 ? usar[0][0] + usar[1][0] : usar[0].slice(0, 3)).toUpperCase();
};

/**
 * Pin con el escudo del dueño de la sede (equipo u organización). Si el dueño no cargó escudo, o
 * la imagen no abre, van sus iniciales. Sin dueño devuelve `undefined`: queda el pin común.
 *
 * Se arma con nodos y no con un string de HTML porque el nombre y la URL los carga cualquiera.
 */
export const pinDeSede = ({ organizacion, equipo }: SedeConDuenio): L.DivIcon | undefined => {
  const duenio = equipo || organizacion;
  if (!duenio || typeof duenio === 'string' || !duenio.nombre) return undefined;

  const pin = document.createElement('div');
  pin.className = 'relative h-11 w-11';
  const punta = document.createElement('span');
  punta.className = 'absolute -bottom-1 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-brand-600';
  const circulo = document.createElement('span');
  circulo.className =
    'absolute inset-0 flex items-center justify-center overflow-hidden rounded-full border-[3px] border-brand-600 bg-white text-xs font-bold text-brand-700 shadow-md';
  pin.append(punta, circulo);

  const ponerIniciales = () => { circulo.textContent = iniciales(duenio.nombre); };
  const src = duenio.escudo || duenio.logo;
  if (src) {
    const img = document.createElement('img');
    img.alt = duenio.nombre;
    img.className = 'h-full w-full object-contain p-0.5';
    img.onerror = ponerIniciales;
    img.src = src;
    circulo.append(img);
  } else ponerIniciales();

  return L.divIcon({ html: pin, className: '', iconSize: [44, 44], iconAnchor: [22, 50], popupAnchor: [0, -46] });
};
