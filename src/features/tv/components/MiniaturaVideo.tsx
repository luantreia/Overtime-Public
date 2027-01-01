import React, { useState } from 'react';
import type { VideoTv } from '../programacion';

/**
 * Miniatura 16:9 de un video de la TV.
 *
 * Con partido cargado se dibuja con sus datos: escudos, resultado y un fondo propio de cada
 * modalidad y categoría. El color dice la categoría y la textura, la pelota: burbujas lisas
 * para Foam, trama y costuras para Cloth. Sin partido, la miniatura de YouTube.
 */

const AZUL = ['#2563eb', '#0b1f5e'];
const MAGENTA = ['#db2777', '#570f3b'];
const VERDE = ['#059669', '#053b30'];
/** Color de cada mitad del fondo (claro, oscuro). Mixto une los de Masculino y Femenino. */
const COLORES: Record<string, [string[], string[]]> = {
  Masculino: [AZUL, AZUL],
  Femenino: [MAGENTA, MAGENTA],
  Mixto: [AZUL, MAGENTA],
  Libre: [VERDE, VERDE],
};

const TEXTURAS: Record<string, string> = {
  Foam: `<g fill="#fff">
    <circle cx="26" cy="160" r="66" fill-opacity=".13"/><circle cx="292" cy="22" r="74" fill-opacity=".13"/>
    <circle cx="118" cy="18" r="24" fill-opacity=".09"/><circle cx="206" cy="168" r="30" fill-opacity=".09"/>
    <circle cx="8" cy="136" r="17" fill-opacity=".16"/><circle cx="270" cy="0" r="19" fill-opacity=".16"/>
  </g>`,
  Cloth: `<defs><pattern id="t" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <path d="M0 2.5h5M5 7.5h5M2.5 5v5M7.5 0v5" stroke="#fff" stroke-opacity=".17" stroke-width="2"/></pattern></defs>
    <rect width="320" height="180" fill="url(#t)"/>
    <g fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="2.5">
      <path d="M-10 108Q66 112 70 190M250 -10Q254 68 330 72"/>
      <path stroke-width="9" stroke-dasharray="2 9" d="M-10 108Q66 112 70 190M250 -10Q254 68 330 72"/>
    </g>`,
};

const fondos = new Map<string, string>();
/** Fondo como data URI, armado una sola vez por combinación. null si no la conocemos. */
const fondoDe = (modalidad = '', categoria = ''): string | null => {
  const colores = COLORES[categoria];
  const textura = TEXTURAS[modalidad];
  if (!colores || !textura) return null;
  const clave = `${modalidad}|${categoria}`;
  let uri = fondos.get(clave);
  if (!uri) {
    const [a, b] = colores;
    const degrade = (id: string, [claro, oscuro]: string[], x1: number, x2: number) =>
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="0" x2="${x2}" y2="180"><stop stop-color="${claro}"/><stop offset="1" stop-color="${oscuro}"/></linearGradient>`;
    const mitades =
      a === b
        ? `<defs>${degrade('a', a, 0, 320)}</defs><rect width="320" height="180" fill="url(#a)"/>`
        : `<defs>${degrade('a', a, 0, 160)}${degrade('b', b, 320, 160)}</defs><rect width="320" height="180" fill="url(#a)"/><path d="M190 0H320V180H130Z" fill="url(#b)"/>`;
    uri = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">${mitades}${textura}</svg>`)}`;
    fondos.set(clave, uri);
  }
  return uri;
};

const iniciales = (nombre: string) => {
  const palabras = nombre.trim().split(/\s+/);
  return (palabras.length > 1 ? palabras.slice(0, 3).map((p) => p[0]).join('') : nombre.trim().slice(0, 2)).toUpperCase();
};

const Escudo: React.FC<{ equipo?: VideoTv['equipoLocal']; fallback: string; lado: 'left' | 'right' }> = ({ equipo, fallback, lado }) => {
  const [roto, setRoto] = useState(false);
  const conImagen = Boolean(equipo?.escudo) && !roto;
  return (
    <span
      className={`absolute top-[25%] block aspect-square w-[25%] overflow-hidden rounded-full shadow-lg ring-2 ring-white/80 ${conImagen ? 'bg-white' : 'bg-slate-950/70'}`}
      style={{ [lado]: '5%' }}
    >
      {conImagen ? (
        <img src={equipo!.escudo} alt="" loading="lazy" draggable={false} onError={() => setRoto(true)} className="h-full w-full object-contain" />
      ) : (
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <text x="50" y="52" textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="36" fontWeight="800">
            {iniciales(equipo?.nombre ?? fallback)}
          </text>
        </svg>
      )}
    </span>
  );
};

/** "3 a 6", o null si el partido no tiene resultado (0 a 0 es un partido sin cargar). */
export const resultadoDe = (v: VideoTv): [number, number] | null =>
  typeof v.marcadorLocal === 'number' && typeof v.marcadorVisitante === 'number' && v.marcadorLocal + v.marcadorVisitante > 0
    ? [v.marcadorLocal, v.marcadorVisitante]
    : null;

const MiniaturaVideo: React.FC<{ video: VideoTv }> = ({ video }) => {
  const fondo = video.partidoId === null ? null : fondoDe(video.modalidad, video.categoria);
  if (!fondo) {
    return (
      <img
        src={`https://i.ytimg.com/vi/${video.partes?.[0]?.videoId ?? video.videoId}/mqdefault.jpg`}
        alt=""
        loading="lazy"
        draggable={false}
        className="aspect-video w-full object-cover"
      />
    );
  }
  const resultado = resultadoDe(video);
  const largo = resultado ? resultado.join('').length : 0;
  return (
    <span aria-hidden="true" className="relative block aspect-video w-full bg-cover" style={{ backgroundImage: `url("${fondo}")` }}>
      {/* El texto va en un SVG para que escale con la tarjeta, de 112 px a la grilla completa. */}
      <svg viewBox="0 0 320 180" className="absolute inset-0 h-full w-full" fill="#fff" textAnchor="middle">
        <text x="160" y="29" fontSize="20" fontWeight="800" letterSpacing="1.5">
          {`${video.modalidad} · ${video.categoria}`.toUpperCase()}
        </text>
        <text x="160" y="85" dominantBaseline="central" fontSize={largo > 3 ? 36 : largo > 2 ? 42 : 54} fontWeight="900">
          {resultado ? resultado.join('–') : 'VS'}
        </text>
      </svg>
      <Escudo equipo={video.equipoLocal} fallback="Local" lado="left" />
      <Escudo equipo={video.equipoVisitante} fallback="Visitante" lado="right" />
    </span>
  );
};

export default MiniaturaVideo;
