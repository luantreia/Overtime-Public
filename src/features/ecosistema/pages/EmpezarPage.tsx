import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { DT_URL, ORGANIZACIONES_URL, PARTIDO_URL } from '../../../shared/utils/appsUrls';
import { managerUrl } from '../../../shared/utils/managerUrl';

/**
 * Pilar 4 de la home: guía de iniciación por rol. Cada persona elige cómo va a usar Overtime
 * y ve los pasos para empezar, con el link directo a la app o sección que le toca.
 * Ver docs/home-pilar-ecosistema.md.
 */

type Enlace = { texto: string; href: string; externo?: boolean };
type Paso = { titulo: string; detalle: string; enlace: Enlace };
type Rol = {
  id: string;
  nombre: string;
  icono: string;
  frase: string;
  pasos: Paso[];
};

const ROLES: Rol[] = [
  {
    id: 'fan',
    nombre: 'Fan',
    icono: '📺',
    frase: 'Querés mirar partidos, seguir a tus equipos y ver quién lidera.',
    pasos: [
      { titulo: 'Mirá los partidos', detalle: 'En vivo y los mejores de la semana, en Overtime TV.', enlace: { texto: 'Ir a Overtime TV', href: '/tv' } },
      { titulo: 'Seguí una competencia', detalle: 'Fixture, tablas de posiciones y resultados de ligas y torneos.', enlace: { texto: 'Ver competencias', href: '/competencias' } },
      { titulo: 'Mirá el ranking', detalle: 'Los jugadores mejor rankeados de League of Dodgeball.', enlace: { texto: 'Ver ranking', href: '/ranking' } },
      { titulo: 'Entendé el juego', detalle: 'Cómo se juega, explicado en jugadas, y el reglamento completo.', enlace: { texto: 'Cómo se juega', href: '/como-se-juega' } },
    ],
  },
  {
    id: 'jugador',
    nombre: 'Jugador',
    icono: '🏐',
    frase: 'Querés tener tu perfil, ver tus números y sumarte a un equipo.',
    pasos: [
      { titulo: 'Encontrá dónde jugar', detalle: 'Aunque nunca hayas jugado: dejá tu WhatsApp y te conectamos con un lugar.', enlace: { texto: 'Quiero jugar', href: '/quiero-jugar' } },
      { titulo: 'Buscate o creá tu perfil', detalle: 'Si ya existe un Jugador con tu nombre, reclamalo. Si no, creá el tuyo.', enlace: { texto: 'Buscar jugadores', href: '/jugadores' } },
      { titulo: 'Mirá tus estadísticas', detalle: 'Partidos, rating y evolución, desde tu ficha de jugador.', enlace: { texto: 'Ir a jugadores', href: '/jugadores' } },
      { titulo: 'Sumate a un equipo', detalle: 'Buscá un equipo cerca o pedí que te inviten a su plantel.', enlace: { texto: 'Ver equipos', href: '/equipos' } },
      { titulo: 'Jugá en La Plaza', detalle: 'En Overtime Manager, la app del jugador: armá o sumate a partidos abiertos.', enlace: { texto: 'Ir a La Plaza', href: managerUrl('/plaza'), externo: true } },
    ],
  },
  {
    id: 'dt',
    nombre: 'DT o capitán',
    icono: '📋',
    frase: 'Querés armar tu equipo, cargar el plantel y organizar los entrenamientos.',
    pasos: [
      { titulo: 'Creá tu equipo', detalle: 'Desde Overtime DT: nombre, escudo y categoría.', enlace: { texto: 'Crear equipo', href: `${DT_URL}/registro`, externo: true } },
      { titulo: 'Armá el plantel', detalle: 'Invitá jugadores y dejá el plantel listo antes de cada competencia.', enlace: { texto: 'Ir a Overtime DT', href: DT_URL, externo: true } },
      { titulo: 'Programá entrenamientos', detalle: 'Fechas y asistencia, para que el equipo llegue preparado.', enlace: { texto: 'Ir a Overtime DT', href: DT_URL, externo: true } },
      { titulo: 'Inscribite en una competencia', detalle: 'Mirá las competencias abiertas y sumá a tu equipo.', enlace: { texto: 'Ver competencias', href: '/competencias' } },
    ],
  },
  {
    id: 'organizador',
    nombre: 'Organizador',
    icono: '🏆',
    frase: 'Querés armar un torneo o una liga para tu club o tu comunidad.',
    pasos: [
      { titulo: 'Creá tu organización', detalle: 'Un club, una liga o una asociación. Queda lista en el momento.', enlace: { texto: 'Crear mi organización', href: `${ORGANIZACIONES_URL}/organizacion/nueva`, externo: true } },
      { titulo: 'Armá el torneo', detalle: 'Fases, fixture y tablas, desde el panel de organizaciones.', enlace: { texto: 'Ir al panel de organizaciones', href: ORGANIZACIONES_URL, externo: true } },
    ],
  },
  {
    id: 'planillero',
    nombre: 'Planillero o árbitro',
    icono: '📝',
    frase: 'Querés cargar partidos y estadísticas, o conocer bien el reglamento.',
    pasos: [
      { titulo: 'Cargá el partido', detalle: 'Desde Overtime Partido, registrá el resultado y las estadísticas.', enlace: { texto: 'Ir a Overtime Partido', href: PARTIDO_URL, externo: true } },
      { titulo: 'Revisá el reglamento', detalle: 'Las reglas oficiales, foam y cloth, para arbitrar con criterio.', enlace: { texto: 'Leer el reglamento', href: '/reglamento' } },
    ],
  },
];

const EnlaceUI = ({ enlace }: { enlace: Enlace }) => {
  const clase =
    'inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-bold text-white shadow-sm hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';
  return enlace.externo ? (
    <a href={enlace.href} className={clase} target="_blank" rel="noopener noreferrer">
      {enlace.texto} <span aria-hidden="true">↗</span>
      <span className="sr-only">(se abre en otra pestaña)</span>
    </a>
  ) : (
    <Link to={enlace.href} className={clase}>
      {enlace.texto} <span aria-hidden="true">→</span>
    </Link>
  );
};

const EmpezarPage: React.FC = () => {
  usePageTitle('Cómo empezar en Overtime', {
    description: 'Guía para empezar en Overtime según tu rol: fan, jugador, DT, organizador o planillero, con los pasos y el link directo a cada app.',
  });
  const [rolId, setRolId] = useState(ROLES[0].id);
  const rol = ROLES.find((r) => r.id === rolId) ?? ROLES[0];

  return (
    <div className="mx-auto max-w-md space-y-5 sm:max-w-2xl">
      <header className="rounded-2xl bg-gradient-to-br from-brand-600 to-brand-700 px-4 py-4 text-white shadow-lg">
        <h1 className="text-xl font-black tracking-tight">Empezá en Overtime</h1>
        <p className="mt-1 text-sm text-brand-50">
          Overtime tiene varias partes. Elegí cómo querés participar y te mostramos por dónde empezar.
          Una sola cuenta te sirve para todas las apps.
        </p>
      </header>

      <section aria-labelledby="empezar-roles" className="space-y-3">
        <h2 id="empezar-roles" className="text-sm font-bold uppercase tracking-wider text-muted">¿Cuál es tu rol?</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Elegí tu rol">
          {ROLES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRolId(r.id)}
              aria-pressed={r.id === rolId}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                r.id === rolId
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300'
              }`}
            >
              <span aria-hidden="true">{r.icono}</span> {r.nombre}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="empezar-pasos" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 id="empezar-pasos" className="text-lg font-black tracking-tight text-slate-900">
          {rol.icono} {rol.nombre}
        </h2>
        <p className="mt-1 text-sm text-muted">{rol.frase}</p>

        <ol className="mt-4 space-y-3">
          {rol.pasos.map((paso, i) => (
            <li key={paso.titulo} className="flex gap-3 rounded-xl bg-slate-50 p-3">
              <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-black text-brand-700 tabular-nums" aria-hidden="true">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <p className="font-bold text-slate-900">{paso.titulo}</p>
                  <p className="text-sm text-muted">{paso.detalle}</p>
                </div>
                <EnlaceUI enlace={paso.enlace} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      <p className="text-center text-sm text-muted">
        <Link to="/" className="font-semibold text-brand-700 underline underline-offset-2">Volver al inicio</Link>
      </p>
    </div>
  );
};

export default EmpezarPage;
