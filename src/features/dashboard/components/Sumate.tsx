import { Link } from 'react-router-dom';

/**
 * Puerta de entrada al resto del ecosistema. Public es lo primero que ve cualquiera, pero
 * jugar, dirigir y organizar viven en otras apps: sin este bloque, nadie de afuera se entera
 * de que existen (hallazgo principal de la recorrida de UX, dic-2026).
 *
 * Las URLs salen del entorno con el dominio de producción como respaldo, igual que hace
 * Organizaciones con el link a Partido.
 */
const DT_URL = (process.env.REACT_APP_DT_URL || 'https://overtime-dt.vercel.app').replace(/\/$/, '');
const ORGANIZACIONES_URL = (process.env.REACT_APP_ORGANIZACIONES_URL || 'https://overtime-organizaciones.vercel.app').replace(/\/$/, '');

const tarjeta = 'flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm';
const boton =
  'mt-auto inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2';

const Sumate = () => (
  <section aria-labelledby="home-sumate">
    <div className="mb-4">
      <h2 id="home-sumate" className="text-lg font-black tracking-tight text-slate-900 sm:text-xl">Sumate a Overtime</h2>
      <p className="text-sm text-slate-500">Además de mirar, podés jugar, dirigir un equipo u organizar tu propio torneo.</p>
    </div>

    <div className="grid gap-4 md:grid-cols-3">
      <div className={tarjeta}>
        <h3 className="font-bold text-slate-900">Quiero jugar</h3>
        <p className="mt-1 text-sm text-slate-600">
          Tu DT te manda un link para reclamar tu perfil de jugador. Con eso ves tus estadísticas y confirmás los entrenamientos.
        </p>
        <p className="mt-2 mb-4 text-sm text-slate-600">¿Todavía no tenés equipo? Buscá uno cerca y escribiles.</p>
        <Link to="/equipos" className={boton}>Buscar un equipo</Link>
      </div>

      <div className={tarjeta}>
        <h3 className="font-bold text-slate-900">Dirijo un equipo</h3>
        <p className="mt-1 mb-4 text-sm text-slate-600">
          Creá tu equipo en el panel del DT: armá el plantel, convocá a entrenamientos e inscribite en torneos.
        </p>
        <a href={`${DT_URL}/registro`} className={boton}>Crear mi equipo</a>
      </div>

      <div className={tarjeta}>
        <h3 className="font-bold text-slate-900">Organizo un torneo</h3>
        <ol className="mt-1 mb-4 list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li>Pedí tu organización desde tu perfil.</li>
          <li>La revisamos y la aprobamos.</li>
          <li>
            Armás el torneo en el{' '}
            <a href={ORGANIZACIONES_URL} className="font-semibold text-brand-600 hover:text-brand-700">panel de organizaciones</a>
            , con el mismo usuario.
          </li>
        </ol>
        <Link to="/perfil" className={boton}>Pedir mi organización</Link>
      </div>
    </div>
  </section>
);

export default Sumate;
