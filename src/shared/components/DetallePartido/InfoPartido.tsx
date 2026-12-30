import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PartidoService, type Partido, type PuestoArbitral } from '../../../features/partidos/services/partidoService';
import SedeMap from '../SedeMap/SedeMap';

const Dato: React.FC<{ nombre: string; ancho?: boolean; children: React.ReactNode }> = ({ nombre, ancho, children }) => (
  <div className={`min-w-0 ${ancho ? 'col-span-2' : ''}`}>
    <dt className="text-2xs font-medium uppercase text-slate-600">{nombre}</dt>
    <dd className="line-clamp-2 break-words text-sm font-medium text-slate-900">{children}</dd>
  </div>
);

/** Un renglón por puesto: "Juez de línea: Ana, Beto". */
const porPuesto = (cuerpo: PuestoArbitral[]) => {
  const puestos = new Map<string, string[]>();
  cuerpo.forEach((c) => puestos.set(c.puesto, [...(puestos.get(c.puesto) ?? []), c.nombre]));
  return [...puestos];
};

/** Datos del partido y, si la sede tiene ubicación, el mapa en el alto que sobra. */
const InfoPartido: React.FC<{ partido: Partido }> = ({ partido }) => {
  const { sede } = partido;
  const id = partido.id || (partido as { _id?: string })._id || '';
  const { data: cuerpo = [] } = useQuery({
    queryKey: ['cuerpo-arbitral', id],
    queryFn: () => PartidoService.getCuerpoArbitral(id),
    enabled: Boolean(id),
    staleTime: 60000,
  });
  const enlace = 'text-brand-600 hover:underline';
  return (
    <div className="flex h-full min-h-0 flex-col relative gap-3 overflow-y-auto p-1 pb-14 lg:pb-1">
      <dl className="grid shrink-0 grid-cols-2 gap-x-3 gap-y-2.5">
        <Dato nombre="Competencia" ancho>
          {partido.competenciaId ? (
            <Link to={`/competencias/${partido.competenciaId}`} className={enlace}>{partido.competencia?.nombre || 'Ver competencia'}</Link>
          ) : (
            partido.competencia?.nombre || 'N/A'
          )}
        </Dato>
        <Dato nombre="Fase">{partido.fase?.nombre || 'N/A'}</Dato>
        <Dato nombre="Escenario">{partido.escenario || 'N/A'}</Dato>
        {sede && (
          <Dato nombre="Sede" ancho>
            <Link to={`/sedes/${sede._id}`} className={enlace}>{sede.nombre}</Link>
            {sede.direccion && <span className="text-slate-600"> · {sede.direccion}</span>}
          </Dato>
        )}
        {porPuesto(cuerpo).map(([puesto, nombres]) => (
          <Dato key={puesto} nombre={puesto}>{nombres.join(', ')}</Dato>
        ))}
      </dl>
      {sede?.coordenadas?.lat != null && sede.coordenadas.lng != null && (
        <SedeMap llenar lat={sede.coordenadas.lat} lng={sede.coordenadas.lng} nombre={sede.nombre} className="min-h-[9rem] flex-1 shrink-0" />
      )}
    </div>
  );
};

export default InfoPartido;
