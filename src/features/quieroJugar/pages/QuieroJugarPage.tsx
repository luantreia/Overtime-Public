import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { registrarEvento } from '../../../shared/observabilidad/medicion';
import { fetchWithAuth } from '../../../utils/apiClient';
import { SedeService } from '../../sedes/services/sedeService';
import PedidoListo from '../components/PedidoListo';
import { diaLargo, getActividadParaIr } from '../services/quieroIrService';

/**
 * "Quiero jugar": alguien sin cuenta deja sus datos y el equipo de Overtime lo conecta por WhatsApp
 * con un lugar para jugar. Con `?sede=<id>` el pedido dice desde qué sede salió. Con `?actividad=<id>&dia=`
 * ya eligió a dónde ir y cuándo: se le pide menos. `&de=amigo` es el link con que alguien lo invitó.
 */
const EXPERIENCIAS = [
  { valor: 'nunca', label: 'Nunca jugué' },
  { valor: 'alguna_vez', label: 'Alguna vez' },
  { valor: 'juego', label: 'Ya juego' },
];

const campo = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';
const etiqueta = 'block text-sm font-semibold text-slate-800';

const QuieroJugarPage: React.FC = () => {
  usePageTitle('Quiero jugar al dodgeball', {
    description: 'Empezá a jugar al dodgeball aunque nunca hayas jugado: dejá tu WhatsApp y te conectamos con un lugar cerca tuyo. Sin crear cuenta.',
  });
  const [params] = useSearchParams();
  const sedeId = params.get('sede') ?? '';
  const { data: sede } = useQuery({
    queryKey: ['sede', sedeId],
    queryFn: () => SedeService.getById(sedeId),
    enabled: !!sedeId,
    retry: false,
  });
  const actividadId = params.get('actividad') ?? '';
  const diaPedido = params.get('dia') ?? '';
  const invitado = params.get('de') === 'amigo';
  const { data: actividad, isLoading: buscando, isError: sinActividad } = useQuery({
    queryKey: ['actividad-para-ir', actividadId, diaPedido],
    queryFn: () => getActividadParaIr(actividadId, diaPedido),
    enabled: !!actividadId,
    retry: false,
    staleTime: 0, // la fecha puede haber pasado
  });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);

  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (enviando) return;
    const datos = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    setEnviando(true);
    setError(null);
    try {
      await fetchWithAuth('/pedidos-jugar', { method: 'POST', useAuth: false, body: {
        ...datos,
        ...(sedeId && { sede: sedeId }),
        ...(invitado && { origen: 'amigo' }),
        ...(actividad && { actividad: { id: actividad.id, dia: actividad.dia } }),
      } });
      registrarEvento('quiero_jugar', { origen: invitado ? 'amigo' : actividad ? 'actividad' : sede ? 'sede' : 'general' });
      setListo(true);
    } catch (err) {
      const conRespuesta = typeof (err as { status?: number }).status === 'number';
      setError(conRespuesta ? (err as Error).message : 'No pudimos enviarlo. Revisá tu conexión y probá de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  if (buscando) return <p className="py-10 text-center text-sm text-muted">Cargando…</p>;
  if (listo && actividad) return <PedidoListo actividad={actividad} />;
  if (listo) {
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <div role="status">
          <h1 className="text-xl font-black text-slate-900">¡Recibimos tu pedido!</h1>
          <p className="mt-2 text-slate-700">Te vamos a escribir por WhatsApp para contarte dónde y cuándo podés jugar.</p>
        </div>
        <Link to="/como-se-juega" className="inline-flex min-h-[44px] items-center rounded-lg bg-brand-600 px-4 font-bold text-white hover:bg-brand-700">
          Mientras tanto, mirá cómo se juega
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-4 pb-6">
      <header>
        <h1 className="text-2xl font-black tracking-tight text-slate-900">{actividad ? (invitado ? 'Te invitaron a jugar al dodgeball' : 'Quiero ir') : 'Quiero jugar'}</h1>
        {sinActividad && (
          <p role="status" className="mt-1 font-semibold text-slate-800">Esa actividad ya no está disponible, pero te ayudamos a encontrar otra.</p>
        )}
        {actividad && (
          <div className="my-2 rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm text-slate-800">
            {diaPedido && diaPedido !== actividad.dia && <p className="mb-1 font-semibold">Esa fecha ya no está. La próxima es:</p>}
            <p className="text-base font-bold first-letter:uppercase">{diaLargo(actividad.dia)}, {actividad.horaInicio} a {actividad.horaFin}</p>
            <p>{actividad.nombre}{actividad.organiza && ` · ${actividad.organiza}`}</p>
            <p>{[actividad.sede?.nombre || actividad.ubicacion, actividad.sede?.direccion].filter(Boolean).join(', ')}</p>
            {actividad.descripcion && <p className="mt-1 whitespace-pre-line break-words">{actividad.descripcion}</p>}
          </div>
        )}
        <p className="mt-1 text-slate-700">
          {actividad ? 'Te escribimos por WhatsApp para confirmarte y contarte qué llevar.' : sede ? `Dejanos tus datos y te ayudamos a sumarte en ${sede.nombre}.` : 'Dejanos tus datos y te conectamos con un lugar cerca tuyo.'}{' '}
          No hace falta saber jugar ni tener equipo.
        </p>
      </header>

      <form onSubmit={enviar} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label htmlFor="qj-nombre" className={etiqueta}>Nombre</label>
          <input id="qj-nombre" name="nombre" required maxLength={80} autoComplete="name" className={campo} />
        </div>
        <div>
          <label htmlFor="qj-telefono" className={etiqueta}>WhatsApp</label>
          <input id="qj-telefono" name="telefono" type="tel" required maxLength={30} autoComplete="tel" placeholder="11 2345 6789" aria-describedby="qj-telefono-ayuda" className={campo} />
          <p id="qj-telefono-ayuda" className="mt-1 text-xs text-muted">Con código de área. Si no es de Argentina, empezá con + y el código de país.</p>
        </div>
        {!actividad && <div>
          <label htmlFor="qj-zona" className={etiqueta}>Barrio o ciudad</label>
          <input id="qj-zona" name="zona" required maxLength={120} className={campo} />
        </div>}
        <fieldset>
          <legend className={etiqueta}>¿Ya jugaste?</legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {EXPERIENCIAS.map((e, i) => (
              <label key={e.valor} className="flex min-h-[44px] cursor-pointer items-center justify-center rounded-lg border border-slate-300 px-1 text-center text-sm font-semibold text-slate-700 focus-within:ring-2 focus-within:ring-brand-500 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-800">
                <input type="radio" name="experiencia" value={e.valor} defaultChecked={i === 0} className="sr-only" />
                {e.label}
              </label>
            ))}
          </div>
        </fieldset>
        {!actividad && <div>
          <label htmlFor="qj-dias" className={etiqueta}>¿Qué días podés? <span className="font-normal text-muted">(opcional)</span></label>
          <input id="qj-dias" name="dias" maxLength={200} placeholder="Martes y jueves a la noche" className={campo} />
        </div>}
        {!invitado && <div>
          <label htmlFor="qj-origen" className={etiqueta}>¿Cómo nos encontraste? <span className="font-normal text-muted">(opcional)</span></label>
          <select id="qj-origen" name="origen" defaultValue="" className={campo}>
            <option value="">Elegí una opción</option>
            <option value="amigo">Por un amigo o conocido</option>
            <option value="redes">Instagram u otra red</option>
            <option value="buscador">Google u otro buscador</option>
            <option value="otro">Otro</option>
          </select>
        </div>}
        {/* Trampa para bots: fuera de la vista, del teclado y de los lectores de pantalla. */}
        <div className="hidden" aria-hidden="true">
          <input name="sitio" tabIndex={-1} autoComplete="off" />
        </div>

        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={enviando} className="min-h-[48px] w-full rounded-lg bg-brand-600 px-4 font-bold text-white hover:bg-brand-700 disabled:opacity-60">
          {enviando ? 'Enviando…' : actividad ? 'Quiero ir' : 'Quiero jugar'}
        </button>
        <p className="text-xs text-muted">Usamos tu teléfono sólo para conectarte con un lugar para jugar. No se publica. <Link to="/privacidad" className="font-semibold underline">Cómo cuidamos tus datos</Link></p>
      </form>

      <p className="text-center text-sm">
        <Link to="/sedes" className="font-semibold text-brand-700 underline underline-offset-2">Ver dónde se juega</Link>
      </p>
    </div>
  );
};

export default QuieroJugarPage;
