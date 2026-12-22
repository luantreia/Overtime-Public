import { Link } from 'react-router-dom';
import { DT_URL } from '../../../shared/utils/appsUrls';

/**
 * Puerta de entrada al resto del ecosistema. Public es lo primero que ve cualquiera, pero
 * jugar, dirigir y organizar viven en otras apps: sin este bloque, nadie de afuera se entera
 * de que existen (hallazgo principal de la recorrida de UX, dic-2026).
 * Compacto a propósito: la home tiene que entrar en una sola vista en escritorio.
 */

const tarjeta =
  'flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm hover:border-brand-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';

const Contenido = ({ titulo, texto }: { titulo: string; texto: string }) => (
  <>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-bold text-slate-900">{titulo}</span>
      <span className="block truncate text-xs text-muted">{texto}</span>
    </span>
    <span className="flex-shrink-0 text-slate-400" aria-hidden="true">›</span>
  </>
);

const Sumate = () => (
  <section aria-labelledby="home-sumate">
    <h2 id="home-sumate" className="mb-2 text-base font-black tracking-tight text-slate-900 sm:text-lg">Sumate a Overtime</h2>
    <div className="grid gap-2 md:grid-cols-3">
      <Link to="/equipos" className={tarjeta}>
        <Contenido titulo="Quiero jugar" texto="Buscá un equipo cerca o reclamá tu perfil." />
      </Link>
      <a href={`${DT_URL}/registro`} className={tarjeta}>
        <Contenido titulo="Dirijo un equipo" texto="Creá tu equipo, plantel y entrenamientos." />
      </a>
      <Link to="/perfil" className={tarjeta}>
        <Contenido titulo="Organizo un torneo" texto="Pedí tu organización y armá el torneo." />
      </Link>
    </div>
  </section>
);

export default Sumate;
