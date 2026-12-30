import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { pinDeSede } from '../../../../shared/components/SedeMap/pinSede';
import type { Sede } from '../../../sedes/services/sedeService';

// Mismo fix de íconos que SedeMap.
// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

type SedeUbicada = Sede & { coordenadas: { lat: number; lng: number } };
const conUbicacion = (s: Sede): s is SedeUbicada =>
  typeof s.coordenadas?.lat === 'number' && typeof s.coordenadas?.lng === 'number';

const idDe = (ref: unknown): string | undefined =>
  typeof ref === 'string' ? ref : (ref as { _id?: string } | null | undefined)?._id;

/** De qué afiliado es cada sede (id → nombre); null si es propia. */
export type Origen = Map<string, string | null>;

/**
 * Las sedes de una organización: las propias, las que le comparten, las de sus afiliados (`origen`) y
 * aquellas donde se jugaron sus partidos. Lo último importa porque una liga casi nunca es dueña de las canchas que usa.
 */
export const sedesDeOrganizacion = (sedes: Sede[], organizacionId: string, partidosPorSede: Map<string, number>, origen: Origen = new Map()): Sede[] =>
  sedes
    .filter((s) =>
      idDe(s.organizacion) === organizacionId ||
      s.compartidaCon?.some((c) => idDe(c.organizacion) === organizacionId) ||
      origen.has(s.id) ||
      partidosPorSede.has(s.id))
    .sort((a, b) =>
      Number(conUbicacion(b)) - Number(conUbicacion(a)) ||
      (partidosPorSede.get(b.id) ?? 0) - (partidosPorSede.get(a.id) ?? 0) ||
      a.nombre.localeCompare(b.nombre, 'es'));

export interface SedesOrganizacionProps {
  sedes: Sede[];
  partidosPorSede: Map<string, number>;
  origen?: Origen;
}

const SedesOrganizacion: React.FC<SedesOrganizacionProps> = ({ sedes, partidosPorSede, origen }) => {
  const enMapa = useMemo(() => sedes.filter(conUbicacion), [sedes]);
  const pines = useMemo(() => new Map(enMapa.map((s) => [s.id, pinDeSede(s)])), [enMapa]);

  return (
    <div className="flex h-full flex-col gap-3 lg:flex-row-reverse">
      {enMapa.length > 0 && (
        <div className="relative isolate z-0 h-[45%] shrink-0 overflow-hidden rounded-xl border border-slate-200 shadow-sm lg:h-full lg:flex-1">
          <MapContainer
            // Una cosa o la otra: con `center` y `zoom`, react-leaflet ignora `bounds`.
            {...(enMapa.length > 1
              ? { bounds: L.latLngBounds(enMapa.map((s) => [s.coordenadas.lat, s.coordenadas.lng])).pad(0.15) }
              : { center: [enMapa[0].coordenadas.lat, enMapa[0].coordenadas.lng] as [number, number], zoom: 14 })}
            scrollWheelZoom={false}
            keyboard={false}
            style={{ height: '100%', width: '100%' }}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {enMapa.map((s) => {
              const icon = pines.get(s.id);
              return (
                <Marker key={s.id} {...(icon && { icon })} position={[s.coordenadas.lat, s.coordenadas.lng]} keyboard={false}>
                  <Popup>
                    <span className="block font-semibold">{s.nombre}</span>
                    <Link to={`/sedes/${s.id}`}>Ver sede</Link>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      )}
      <ul
        aria-label="Lista de sedes"
        className={`min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white pb-14 shadow-sm lg:pb-0 ${enMapa.length > 0 ? 'lg:max-w-sm' : ''}`}
      >
        {sedes.map((s) => {
          const jugados = partidosPorSede.get(s.id) ?? 0;
          return (
            <li key={s.id}>
              <Link
                to={`/sedes/${s.id}`}
                className="block px-3 py-2.5 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500"
              >
                <span className="block text-sm font-semibold text-slate-900">{s.nombre}</span>
                {s.direccion && <span className="block text-xs text-slate-600">{s.direccion}</span>}
                <span className="block text-2xs text-muted">
                  {[origen?.get(s.id) && `De ${origen.get(s.id)}`, jugados > 0 && `${jugados} ${jugados === 1 ? 'partido' : 'partidos'}`, !conUbicacion(s) && 'Ubicación sin cargar']
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default SedesOrganizacion;
