import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { pinDeSede, type SedeConDuenio } from './pinSede';

// Fix for default marker icon in leaflet
// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface SedeMapProps {
  lat: number;
  lng: number;
  nombre?: string;
  className?: string;
  /** Si está, el pin lleva el escudo de su dueño. */
  sede?: SedeConDuenio;
  /** El mapa ocupa el alto que le dé su contenedor (por `className`) en vez de uno fijo. */
  llenar?: boolean;
}

/** Leaflet mide una sola vez al montar: si después cambia el tamaño, quedan zonas grises. */
const SeguirTamano: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => {
  const mapa = useMap();
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      mapa.invalidateSize({ animate: false });
      mapa.setView([lat, lng], mapa.getZoom(), { animate: false });
    });
    ro.observe(mapa.getContainer());
    return () => ro.disconnect();
  }, [mapa, lat, lng]);
  return null;
};

/**
 * El mapa es una imagen estática (sin arrastre ni zoom con gestos), así que no lo dejamos entrar
 * en el orden de Tab: Leaflet hacía foco en el contenedor y en el marcador sin que eso sirviera de
 * nada. Lo útil para todos, y lo único accesible por teclado, es el link "Cómo llegar".
 */
const SedeMap: React.FC<SedeMapProps> = ({ lat, lng, nombre, className = '', sede, llenar = false }) => {
  const icon = useMemo(() => (sede ? pinDeSede(sede) : undefined), [sede]);
  const comoLlegar = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  return (
    <div className={llenar ? `flex flex-col ${className}` : className}>
    <div
      className={`${llenar ? 'min-h-0 flex-1' : 'h-40 sm:h-56'} relative z-0 rounded-xl overflow-hidden border border-slate-200 shadow-inner`}
    >
      <MapContainer
        keyboard={false}
        zoomControl={false}
        center={[lat, lng]}
        zoom={15}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom={false}
        dragging={false}
        doubleClickZoom={false}
        touchZoom={false}
      >
        {llenar && <SeguirTamano lat={lat} lng={lng} />}
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <Marker {...(icon && { icon })} position={[lat, lng]} keyboard={false}>
          {nombre && <Popup>{nombre}</Popup>}
        </Marker>
      </MapContainer>
    </div>
      <a
        href={comoLlegar}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex shrink-0 items-center gap-1 self-start rounded text-sm font-semibold text-brand-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        Cómo llegar<span aria-hidden="true"> ↗</span>
        <span className="sr-only"> (se abre en Google Maps, en una pestaña nueva)</span>
      </a>
    </div>
  );
};

export default SedeMap;
