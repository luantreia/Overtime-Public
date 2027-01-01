import React, { useEffect, useMemo, useState } from 'react';
import {
  getTablaFase,
  ordenarFilas,
  estaCalculada,
  type FilaTabla,
  type ReglasTabla,
  type Zona,
} from '../../../features/competencias/services/tablaFaseService';
import { Escudo } from './Escudo';
import { ReglasTorneo } from './ReglasTorneo';

/** Cada zona lleva un símbolo distinto: se entiende sin el color. */
const ZONAS: Record<Zona, { simbolo: string; texto: string }> = {
  asciende: { simbolo: '▲', texto: 'Asciende' },
  promocion: { simbolo: '◆', texto: 'Juega la promoción' },
  desciende: { simbolo: '▼', texto: 'Desciende' },
};

/**
 * Forma que aceptaba esta tabla antes de consumir `/fases/:id/tabla`. Se mantiene para las
 * pantallas que ya tienen las participaciones cargadas y no quieren un request extra.
 *
 * `escudo`, `clasificado` y `eliminado` son opcionales: quien ya los tenga cargados los
 * aprovecha (escudo real, fila teñida); quien arme esto a mano sin ellos ve la fila neutra y el
 * círculo con iniciales, en vez de que la tabla invente una señal que nadie confirmó.
 */
export interface ParticipacionFase {
  id: string;
  participacionTemporada: {
    equipo: {
      _id?: string;
      nombre: string;
      escudo?: string | null;
    };
  };
  grupo?: string;
  division?: string;
  puntos: number;
  partidosJugados: number;
  partidosGanados: number;
  partidosPerdidos: number;
  partidosEmpatados: number;
  diferenciaPuntos: number;
  posicion?: number;
  /** Opcionales: el caller que ya los tenga cargados (no todos los que arman esto a mano los
   * traen) los aprovecha para teñir la fila y mostrar el escudo; si no vienen, la fila se ve
   * neutra en vez de asumir un valor que nadie confirmó. */
  clasificado?: boolean;
  eliminado?: boolean;
}

interface TablaPosicionesProps {
  faseId?: string;
  participaciones?: ParticipacionFase[];
  /** id del equipo del usuario, si corresponde: resalta su fila. Aditivo — quien no lo pasa no ve cambios. */
  destacarEquipo?: string;
  /** Si se pasa, cada fila de equipo se vuelve clickeable e invoca esto en vez de no hacer nada. */
  onEquipoClick?: (equipo: { _id: string; nombre: string; escudo?: string }) => void;
  /**
   * Zonas/grupos lado a lado (2 columnas en tablet, 3 en escritorio) en vez de apiladas, para que
   * una fase con varias zonas entre en una sola vista. Opt-in: quien no lo pasa no ve cambios.
   */
  zonasEnGrilla?: boolean;
  /** 'cancha': para ir sobre el fondo verde (FondoCancha): translúcida, marfil y dorado viejo. */
  variante?: 'clara' | 'cancha';
}

/** Clases por variante: la clara es la de siempre; 'cancha' va sobre el paño verde. */
const ESTILOS = {
  clara: {
    bloque: 'border border-slate-200',
    cabecera: 'border-b border-slate-100 bg-slate-50',
    titulo: 'text-slate-900',
    tabla: 'bg-white',
    th: 'text-slate-500',
    pos: 'text-muted',
    pos1: 'text-muted',
    equipo: 'text-slate-900',
    num: 'text-slate-600',
    pts: 'text-slate-900',
    difPos: 'text-emerald-600',
    difNeg: 'text-red-600',
    difCero: 'text-slate-500',
    clasif: 'bg-emerald-50/60',
    elim: 'bg-red-50/50',
    linea: 'border-slate-50',
    corte: 'border-emerald-400',
    hover: 'hover:bg-slate-50',
    pie: 'border-t border-slate-100 bg-slate-50 text-slate-500',
    marcaClasif: 'bg-emerald-200',
    marcaElim: 'bg-red-200',
    reglas: 'border border-slate-200 bg-slate-50 text-slate-700',
    seBajo: 'text-slate-600',
    zona: { asciende: 'text-emerald-700', promocion: 'text-amber-700', desciende: 'text-red-700' },
  },
  cancha: {
    bloque: 'border border-white/15 bg-black/15 shadow-lg backdrop-blur-sm',
    cabecera: 'border-b border-white/10 bg-black/20',
    titulo: 'text-[#f5f1e3] tracking-wide uppercase',
    tabla: 'bg-transparent',
    th: 'text-white/60',
    pos: 'text-white/60',
    pos1: 'text-[#e6c36a]',
    equipo: 'text-white',
    num: 'text-white/80',
    pts: 'text-[#e6c36a]',
    difPos: 'text-emerald-200',
    difNeg: 'text-rose-200',
    difCero: 'text-white/60',
    // Sin fondos de color en las filas (rompían el estilo): el corte de clasificación lo marca la
    // línea punteada dorada, y los eliminados se atenúan.
    clasif: '',
    elim: 'opacity-60',
    linea: 'border-white/10',
    corte: 'border-[#e6c36a]/70',
    hover: 'hover:bg-white/10',
    pie: 'border-t border-white/10 bg-black/20 text-white/70',
    marcaClasif: 'bg-[#f5f1e3]/60',
    marcaElim: 'bg-black/40 ring-1 ring-white/30',
    reglas: 'border border-white/15 bg-black/20 text-white/80',
    seBajo: 'text-white/70',
    zona: { asciende: 'text-emerald-200', promocion: 'text-[#e6c36a]', desciende: 'text-rose-200' },
  },
} as const;

/** Fila normalizada: las dos vías de entrada (fetch y props) terminan acá. */
type Fila = {
  id: string;
  equipoId: string | null;
  nombre: string;
  escudo: string | null;
  grupo: string | null;
  division: string | null;
  posicion: number | null;
  puntos: number;
  partidosJugados: number;
  partidosGanados: number;
  partidosPerdidos: number;
  diferenciaPuntos: number;
  clasificado: boolean;
  eliminado: boolean;
  seBajo: boolean;
  zona: Zona | null;
};

const desdeEndpoint = (f: FilaTabla): Fila => ({
  id: f._id,
  equipoId: f.equipo?._id ?? null,
  nombre: f.equipo?.nombre || 'Equipo desconocido',
  escudo: f.equipo?.escudo ?? null,
  grupo: f.grupo,
  division: f.division,
  posicion: f.posicion,
  puntos: f.puntos,
  partidosJugados: f.partidosJugados,
  partidosGanados: f.partidosGanados,
  partidosPerdidos: f.partidosPerdidos,
  diferenciaPuntos: f.diferenciaPuntos,
  clasificado: f.clasificado,
  eliminado: f.eliminado,
  seBajo: f.seBajo ?? false,
  zona: f.zona ?? null,
});

const desdeProps = (p: ParticipacionFase): Fila => ({
  id: p.id,
  equipoId: p.participacionTemporada?.equipo?._id ?? null,
  nombre: p.participacionTemporada?.equipo?.nombre || 'Equipo desconocido',
  escudo: p.participacionTemporada?.equipo?.escudo ?? null,
  grupo: p.grupo ?? null,
  division: p.division ?? null,
  posicion: p.posicion ?? null,
  puntos: p.puntos,
  partidosJugados: p.partidosJugados,
  partidosGanados: p.partidosGanados,
  partidosPerdidos: p.partidosPerdidos,
  diferenciaPuntos: p.diferenciaPuntos,
  clasificado: p.clasificado ?? false,
  eliminado: p.eliminado ?? false,
  seBajo: false,
  zona: null,
});

/**
 * Tabla de posiciones de una fase.
 *
 * No calcula nada ni reordena por puntos: el orden lo define `posicion`, que el backend escribe
 * aplicando los criterios de desempate configurados en la fase (`configuracion.criteriosDesempate`).
 * Reordenar acá por puntos —como hacía antes— descartaba silenciosamente esos criterios y podía
 * mostrar un orden distinto al oficial en cuanto dos equipos empataban.
 */
export const TablaPosiciones: React.FC<TablaPosicionesProps> = ({ faseId, participaciones: participacionesProp, destacarEquipo, onEquipoClick, zonasEnGrilla, variante = 'clara' }) => {
  const e = ESTILOS[variante];
  const [filas, setFilas] = useState<Fila[]>(() =>
    participacionesProp ? participacionesProp.map(desdeProps) : [],
  );
  const [calculada, setCalculada] = useState(() =>
    participacionesProp ? estaCalculada(participacionesProp.map(desdeProps)) : true,
  );
  const [reglas, setReglas] = useState<ReglasTabla | null>(null);
  const [loading, setLoading] = useState(!participacionesProp);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (participacionesProp) {
      const normalizadas = participacionesProp.map(desdeProps);
      setFilas(normalizadas);
      setCalculada(estaCalculada(normalizadas));
      setReglas(null);
      setLoading(false);
      return;
    }

    if (!faseId) return;

    let cancelado = false;
    setLoading(true);
    setError(null);

    getTablaFase(faseId)
      .then((data) => {
        if (cancelado) return;
        setFilas(data.posiciones.map(desdeEndpoint));
        setCalculada(data.calculada);
        setReglas(data.reglas ?? null);
      })
      .catch(() => {
        if (!cancelado) setError('Error al cargar la tabla de posiciones');
      })
      .finally(() => {
        if (!cancelado) setLoading(false);
      });

    return () => {
      cancelado = true;
    };
  }, [faseId, participacionesProp]);

  /**
   * Las fases con grupos o divisiones son varias tablas, no una sola con una columna extra.
   * Importa además para la numeración: en esas fases `posicion` es relativa al grupo.
   */
  const bloques = useMemo(() => {
    const mapa = new Map<string, Fila[]>();
    for (const fila of filas) {
      const clave = fila.grupo || fila.division || 'general';
      const lista = mapa.get(clave);
      if (lista) lista.push(fila);
      else mapa.set(clave, [fila]);
    }
    // Un Map conserva el orden de INSERCIÓN, que acá es "como vino de la API" — no alfabético.
    // Sin este sort, la Zona B podía aparecer antes que la Zona A simplemente porque el backend
    // devolvió esas filas primero, cambiando de lugar en cada fetch según el orden interno de
    // Mongo, no según algo que el usuario reconozca.
    return [...mapa.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }))
      .map(([clave, lista]) => [clave, ordenarFilas(lista)] as const);
  }, [filas]);

  if (loading) {
    return (
      <div className="space-y-2" role="status" aria-label="Cargando tabla de posiciones">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-8 rounded-lg bg-slate-100 animate-pulse" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </div>
    );
  }

  return (
    <div className="tabla-posiciones w-full">
      {!calculada && filas.length > 0 && (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] leading-snug text-amber-800">
          <span aria-hidden>⚠</span>
          <span>
            <span className="font-bold">Tabla provisoria.</span> Esta fase todavía no fue recalculada por
            la organización, así que el orden sale de puntos y diferencia, y no de los criterios de
            desempate configurados.
          </span>
        </div>
      )}

      {/* Con una sola división no hay a dónde moverse. */}
      {reglas && new Set(filas.map((f) => f.division).filter(Boolean)).size > 1 && (
        <ReglasTorneo reglas={reglas} className={e.reglas} />
      )}

      <div className={zonasEnGrilla && bloques.length > 1 ? `grid items-start gap-3 md:grid-cols-2 ${bloques.length > 2 ? 'xl:grid-cols-3' : ''} [&>div]:mb-0` : ''}>
      {bloques.map(([clave, lista]) => {
        const hayClasificados = lista.some((f) => f.clasificado);
        const hayEliminados = lista.some((f) => f.eliminado);
        const zonas = (Object.keys(ZONAS) as Zona[]).filter((z) => lista.some((f) => f.zona === z));
        // Última fila clasificada consecutiva desde el principio: ahí va la línea de corte.
        let ultimoClasificadoIdx = -1;
        for (let i = 0; i < lista.length; i++) {
          if (lista[i].clasificado) ultimoClasificadoIdx = i;
          else break;
        }

        return (
          <div key={clave} className={`mb-4 last:mb-0 overflow-hidden rounded-xl ${e.bloque}`}>
            <div className={`flex flex-wrap items-baseline gap-2 px-3 py-2 ${e.cabecera}`}>
              <b className={`text-[13px] font-extrabold ${e.titulo}`}>
                {clave === 'general' ? 'Tabla de posiciones' : clave}
              </b>
            </div>
            <div className="overflow-x-auto">
              {/*
                `table-fixed` + un ancho explícito por columna: sin esto, cada zona es una
                <table> independiente y el layout automático de HTML calcula el ancho de cada
                columna a partir de SU PROPIO contenido más ancho. Con nombres de equipo de
                largo distinto entre zonas (p. ej. "Linces de Alm. Brown" en una zona, "Hydra" en
                otra), las columnas de PJ/PG/PP/Dif/Pts terminaban en una posición horizontal
                distinta en cada tabla — dos zonas de la misma fase, con columnas que no
                alineaban entre sí. Anchos fijos e iguales en las siete columnas garantizan que
                todas las zonas de una fase se vean con la misma proporción.
              */}
              <table className={`w-full table-fixed border-collapse [font-variant-numeric:tabular-nums] ${e.tabla}`}>
                <caption className="sr-only">
                  {clave === 'general' ? 'Tabla de posiciones' : `Tabla de posiciones, ${clave}`}
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className={`w-8 py-1.5 px-2 text-left text-2xs font-extrabold uppercase tracking-wide ${e.th}`}>#</th>
                    <th scope="col" className={`py-1.5 px-2 text-left text-2xs font-extrabold uppercase tracking-wide ${e.th}`}>Equipo</th>
                    <th scope="col" className={`w-11 py-1.5 px-1 text-center text-2xs font-extrabold uppercase tracking-wide ${e.th}`}><abbr title="Partidos jugados" className="no-underline">PJ</abbr></th>
                    <th scope="col" className={`w-11 py-1.5 px-1 text-center text-2xs font-extrabold uppercase tracking-wide hidden sm:table-cell ${e.th}`}><abbr title="Partidos ganados" className="no-underline">PG</abbr></th>
                    <th scope="col" className={`w-11 py-1.5 px-1 text-center text-2xs font-extrabold uppercase tracking-wide hidden sm:table-cell ${e.th}`}><abbr title="Partidos perdidos" className="no-underline">PP</abbr></th>
                    <th scope="col" className={`w-14 py-1.5 px-1 text-center text-2xs font-extrabold uppercase tracking-wide hidden md:table-cell ${e.th}`}><abbr title="Diferencia de puntos" className="no-underline">Dif</abbr></th>
                    <th scope="col" className={`w-14 py-1.5 px-1 text-center text-2xs font-extrabold uppercase tracking-wide ${e.th}`}><abbr title="Puntos" className="no-underline">Pts</abbr></th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((p, index) => {
                    const esPropio = destacarEquipo && p.equipoId === destacarEquipo;
                    const esCorte = hayClasificados && index === ultimoClasificadoIdx && ultimoClasificadoIdx < lista.length - 1;
                    const clickable = Boolean(onEquipoClick && p.equipoId);
                    const handleClick = clickable
                      ? () => onEquipoClick!({ _id: p.equipoId as string, nombre: p.nombre, escudo: p.escudo ?? undefined })
                      : undefined;
                    return (
                      <tr
                        key={p.id}
                        // La fila sigue siendo fila (un role="button" acá borraba la semántica de
                        // tabla para el lector de pantalla). El click en cualquier parte de la fila
                        // queda para el mouse; con teclado se entra por el botón del nombre, cuyo
                        // click sube hasta acá.
                        onClick={handleClick}
                        className={[
                          p.clasificado ? e.clasif : p.eliminado ? e.elim : '',
                          esPropio ? 'bg-brand-50 shadow-[inset_3px_0_0_0_#3b5dff]' : '',
                          esCorte ? `border-b-2 border-dashed ${e.corte}` : `border-b last:border-b-0 ${e.linea}`,
                          clickable ? `cursor-pointer ${e.hover}` : '',
                        ].filter(Boolean).join(' ')}
                      >
                        <td className={`py-1.5 px-2 text-2xs font-bold ${(p.posicion ?? index + 1) === 1 ? e.pos1 : e.pos}`}>
                          {p.posicion ?? index + 1}
                        </td>
                        <td className={`py-1.5 px-2 text-[12.5px] font-semibold ${e.equipo}`}>
                          <div className="flex min-w-0 items-center gap-1.5">
                            <Escudo nombre={p.nombre} semilla={p.equipoId ?? p.id} src={p.escudo} />
                            {/* Sin max-w fijo: con table-fixed el ancho real de esta celda ya
                                es consistente entre zonas, así que trunca al espacio que le
                                queda de verdad (flex-1 + min-w-0, no un límite arbitrario que
                                podía sobrar o quedarse corto según la columna). */}
                            {clickable ? (
                              <button
                                type="button"
                                className="min-w-0 flex-1 truncate rounded text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                              >
                                {p.nombre}
                              </button>
                            ) : (
                              <span className="min-w-0 flex-1 truncate">{p.nombre}</span>
                            )}
                            {p.seBajo && <span className={`shrink-0 text-2xs font-bold ${e.seBajo}`}>Se bajó</span>}
                            {p.zona && (
                              <span className={`shrink-0 text-2xs ${e.zona[p.zona]}`} title={ZONAS[p.zona].texto}>
                                <span aria-hidden="true">{ZONAS[p.zona].simbolo}</span>
                                <span className="sr-only">({ZONAS[p.zona].texto.toLowerCase()})</span>
                              </span>
                            )}
                            {/* El estado se ve sólo por el color de fondo de la fila: lo decimos en texto. */}
                            {p.clasificado && <span className="sr-only">(clasifica)</span>}
                            {!p.clasificado && p.eliminado && <span className="sr-only">(eliminado)</span>}
                          </div>
                        </td>
                        <td className={`py-1.5 px-2 text-center text-[12.5px] ${e.num}`}>{p.partidosJugados}</td>
                        <td className={`py-1.5 px-2 text-center text-[12.5px] hidden sm:table-cell ${e.num}`}>{p.partidosGanados}</td>
                        <td className={`py-1.5 px-2 text-center text-[12.5px] hidden sm:table-cell ${e.num}`}>{p.partidosPerdidos}</td>
                        <td className={`py-1.5 px-2 text-center text-[12.5px] hidden md:table-cell ${p.diferenciaPuntos > 0 ? e.difPos : p.diferenciaPuntos < 0 ? e.difNeg : e.difCero}`}>
                          {p.diferenciaPuntos > 0 ? `+${p.diferenciaPuntos}` : p.diferenciaPuntos}
                        </td>
                        <td className={`py-1.5 px-2 text-center text-[12.5px] font-extrabold ${e.pts}`}>{p.puntos}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* En 'cancha' no hay colores de fila que explicar: sólo se explican las zonas. */}
            {(zonas.length > 0 || (variante === 'clara' && (hayClasificados || hayEliminados))) && (
              <div className={`flex flex-wrap gap-3 px-3 py-1.5 text-2xs ${e.pie}`}>
                {zonas.map((z) => (
                  <span key={z} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className={e.zona[z]}>{ZONAS[z].simbolo}</span>
                    {ZONAS[z].texto}
                  </span>
                ))}
                {variante === 'clara' && hayClasificados && (
                  <span className="flex items-center gap-1.5">
                    <i className={`inline-block h-2 w-2 rounded-sm ${e.marcaClasif}`} />
                    Clasifica
                  </span>
                )}
                {variante === 'clara' && hayEliminados && (
                  <span className="flex items-center gap-1.5">
                    <i className={`inline-block h-2 w-2 rounded-sm ${e.marcaElim}`} />
                    Eliminado
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
      </div>
    </div>
  );
};
