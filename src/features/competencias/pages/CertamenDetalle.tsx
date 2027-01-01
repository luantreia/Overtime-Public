import React from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { formatDate } from '../../../shared/utils/formatDate';
import { BackButton, LoadingSpinner } from '../../../shared/components';
import { mapEstadoVariante } from '../../../shared/utils/competenciaEstado';
import Anfitrionas from '../components/Anfitrionas';
import { CertamenService, esLod, type CategoriaDeEdicion, type Certamen, type EdicionCertamen } from '../services/certamenService';

const ESTADO = { proxima: 'Próxima', en_curso: 'En curso', finalizada: 'Terminó' };

const fechas = (e: EdicionCertamen) => {
  if (!e.fechaInicio) return '';
  const [desde, hasta] = [formatDate(e.fechaInicio), e.fechaFin ? formatDate(e.fechaFin) : ''];
  return hasta && hasta !== desde ? `${desde} al ${hasta}` : desde;
};

const FilaCategoria = ({ c, terminada }: { c: CategoriaDeEdicion; terminada: boolean }) => (
  <li>
    <Link
      to={`/competencias/${c.competencia}?temporada=${c.temporada}&tab=resultados`}
      aria-label={`${c.modalidad} ${c.categoria}`}
      aria-describedby={`cat-${c.temporada}`}
      className="flex min-h-[48px] items-center gap-3 px-3 py-1.5 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 lg:min-h-[64px] lg:px-4"
    >
      <span className="w-20 shrink-0 text-sm font-bold text-slate-900 lg:w-24">{c.categoria}</span>
      <span id={`cat-${c.temporada}`} className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        {c.ganador ? (
          <>
            {c.ganador.escudo && <img src={c.ganador.escudo} alt="" loading="lazy" className="h-7 w-7 shrink-0 object-contain" />}
            <span className="min-w-0">
              <span className="block text-2xs font-semibold text-muted">Campeón</span>
              <span className="block truncate font-semibold text-slate-900">{c.ganador.nombre}</span>
            </span>
          </>
        ) : (
          <span className="truncate text-xs text-slate-600">
            {terminada ? 'Sin campeón cargado' : c.equipos ? `${c.equipos} ${c.equipos === 1 ? 'equipo' : 'equipos'}` : 'Equipos a confirmar'}
          </span>
        )}
      </span>
      <span aria-hidden="true" className="text-lg text-slate-500">›</span>
    </Link>
  </li>
);

const ESTADO_LOD = { en_curso: 'En curso', proximamente: 'Próxima', finalizada: 'Terminó', cancelada: 'Cancelada' };

/** LoD: cada modalidad con su propio ranking, sin ediciones para elegir. */
const CategoriasLod = ({ certamen }: { certamen: Certamen }) => (
  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-14 lg:pb-0">
    <ul aria-label="Rankings" className="grid gap-3 sm:grid-cols-2">
      {certamen.categorias.map((c) => (
        <li key={c._id}>
          <Link
            to={`/competencias/${c._id}?tab=leaderboard`}
            className="flex min-h-[72px] items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold text-slate-900">{c.modalidad} {c.categoria}</span>
              <span className="block text-xs text-slate-600">{ESTADO_LOD[mapEstadoVariante(c.estado)]}</span>
            </span>
            <span className="shrink-0 text-sm font-semibold text-brand-700">Ver ranking</span>
          </Link>
        </li>
      ))}
    </ul>
  </div>
);

/** "El Nacional": se elige la edición y se ven juntas sus categorías, con el campeón de cada una. */
const CertamenDetalle: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const { data: certamen, isLoading, error } = useQuery({
    queryKey: ['certamen', id],
    queryFn: () => CertamenService.getById(id),
    enabled: !!id,
  });
  usePageTitle(certamen?.nombre, certamen ? {
    description: certamen.descripcion ||
      `${certamen.nombre}: dodgeball${certamen.organizacion ? ` organizado por ${certamen.organizacion.nombre}` : ''}${esLod(certamen) ? '. Ranking de League of Dodgeball en cada modalidad.' : '. Todas las categorías, ediciones y campeones.'}`,
    image: certamen.foto || certamen.organizacion?.logo,
  } : {});

  if (isLoading) return <LoadingSpinner fullScreen message="Cargando competencia..." />;
  if (error || !certamen) {
    return (
      <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-center">
        <p className="text-red-600">No pudimos cargar esta competencia.</p>
        <BackButton fallback="/competencias" label="Volver a competencias" className="justify-center" />
      </div>
    );
  }

  const { ediciones } = certamen;
  const edicion = ediciones.find((e) => e._id === params.get('edicion')) ?? ediciones.find((e) => e.estado === 'en_curso') ?? ediciones[0];
  const modalidades = [...new Set((edicion?.categorias ?? []).map((c) => c.modalidad))];
  const imagen = certamen.foto || certamen.organizacion?.logo;

  return (
    // Una sola vista: encabezado y edición fijos; las categorías toman el resto.
    <div className="mx-auto flex h-[calc(100dvh-var(--alto-header,3.5rem)-var(--alto-barra-inferior,4rem)-1.5rem)] min-h-[24rem] max-w-5xl flex-col gap-2.5 lg:h-[calc(100dvh-var(--alto-header,4rem)-3rem)]">
      <header className="flex shrink-0 items-center gap-2">
        <BackButton fallback="/competencias" label="" aria-label="Volver" className="h-11 w-9 shrink-0 justify-center text-lg" />
        {imagen && <img src={imagen} alt="" className="h-11 w-11 shrink-0 rounded-lg bg-white object-contain ring-1 ring-slate-200" />}
        <div className="min-w-0 flex-1">
          <h1 className="line-clamp-2 text-lg font-black leading-tight text-slate-900 sm:text-2xl">{certamen.nombre}</h1>
          {certamen.organizacion && (
            <Link to={`/organizaciones/${certamen.organizacion._id}`} className="block truncate text-xs font-medium text-brand-700 hover:underline">{certamen.organizacion.nombre}</Link>
          )}
        </div>
      </header>

      {esLod(certamen) ? <CategoriasLod certamen={certamen} /> : !edicion ? (
        <p className="flex flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-center text-sm text-muted">Todavía no hay ninguna edición cargada.</p>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
            <label className="flex min-w-0 max-w-full items-center gap-2 text-sm font-semibold text-slate-700">
              Edición
              <select
                value={edicion._id}
                onChange={(e) => setParams({ edicion: e.target.value }, { replace: true })}
                className="h-11 min-w-0 truncate rounded-lg border border-slate-300 bg-white py-0 pl-3 pr-9 text-sm font-bold text-slate-900"
              >
                {ediciones.map((e) => <option key={e._id} value={e._id}>{e.nombre}</option>)}
              </select>
            </label>
            <p className="text-xs text-slate-600">{[ESTADO[edicion.estado], fechas(edicion)].filter(Boolean).join(' · ')}</p>
            <Anfitrionas lista={edicion.anfitrionas} />
          </div>
          <div className={`min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pb-14 lg:space-y-0 lg:pb-0 ${modalidades.length > 1 ? 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-4' : ''}`}>
            {modalidades.map((m) => (
              <section key={m} aria-labelledby={`mod-${m}`}>
                <h2 id={`mod-${m}`} className="mb-1 text-sm font-bold text-slate-900">{m}</h2>
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  {edicion.categorias.filter((c) => c.modalidad === m).map((c) => <FilaCategoria key={c.temporada} c={c} terminada={edicion.estado === 'finalizada'} />)}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default CertamenDetalle;
