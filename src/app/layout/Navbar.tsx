import React from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpenIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  HomeIcon,
  InformationCircleIcon,
  MapPinIcon,
  QuestionMarkCircleIcon,
  RocketLaunchIcon,
  ShieldCheckIcon,
  TrophyIcon,
  TvIcon,
  UserCircleIcon,
  UsersIcon,
} from '@heroicons/react/24/outline';
import BarraNavegacion from '../../shared/components/BarraNavegacion';
import { useAuth } from '../providers/AuthContext';

/** Los pilares de la home + Inicio. Todo lo demás va en «Más». */
const PRINCIPALES = [
  { to: '/', label: 'Inicio', Icon: HomeIcon },
  { to: '/ranking', label: 'Ranking', Icon: ChartBarIcon },
  { to: '/competencias', label: 'Competencias', Icon: TrophyIcon },
  { to: '/tv', label: 'TV', Icon: TvIcon },
];

const SECUNDARIAS = [
  { to: '/empezar', label: 'Cómo empezar', Icon: RocketLaunchIcon },
  { to: '/partidos', label: 'Partidos', Icon: CalendarDaysIcon },
  { to: '/jugadores', label: 'Jugadores', Icon: UsersIcon },
  { to: '/equipos', label: 'Equipos', Icon: ShieldCheckIcon },
  { to: '/sedes', label: 'Sedes', Icon: MapPinIcon },
  { to: '/mundial-2026', label: 'Mundial 2026', Icon: TrophyIcon },
  { to: '/como-se-juega', label: 'Cómo se juega', Icon: QuestionMarkCircleIcon },
  { to: '/reglas-dodgeball', label: 'Reglas', Icon: BookOpenIcon },
  { to: '/reglamento', label: 'Reglamento', Icon: BookOpenIcon },
  { to: '/privacidad', label: 'Privacidad', Icon: InformationCircleIcon },
];

const RANKED = [{ to: '/lod', label: '¿Qué es LoD?', Icon: InformationCircleIcon }];

const CUENTA = [
  { to: '/perfil', label: 'Perfil', Icon: UserCircleIcon },
  { to: '/solicitudes', label: 'Mis Solicitudes', Icon: ClipboardDocumentListIcon },
];

const Navbar: React.FC = () => {
  const { isAuthenticated, user, isLoading } = useAuth();

  let pie = null;
  if (isLoading) pie = <div className="mx-2 h-9 animate-pulse rounded-lg bg-slate-200" />;
  else if (!isAuthenticated) {
    pie = (
      <div className="flex gap-2 pb-1">
        <Link to="/login" className="flex-1 rounded-lg border border-slate-200 px-2 py-2.5 text-center text-sm font-medium text-slate-700 hover:bg-slate-50 lg:py-2">
          Iniciar sesión
        </Link>
        <Link to="/register" className="flex-1 rounded-lg bg-brand-600 px-2 py-2.5 text-center text-sm font-medium text-white hover:bg-brand-700 lg:py-2">
          Registrarse
        </Link>
      </div>
    );
  }

  return (
    <BarraNavegacion
      marca="OT"
      logo="/logo.png"
      nombre="Overtime Dodgeball"
      bajada="El dodgeball, en un solo lugar."
      inicio="/"
      principales={PRINCIPALES}
      secundarias={[
        { links: SECUNDARIAS },
        { titulo: 'Ranked', links: RANKED },
        ...(isAuthenticated ? [{ titulo: user?.nombre || 'Tu cuenta', links: CUENTA }] : []),
      ]}
      // Se navega con o sin cuenta: la barra se ve siempre.
      autenticado
      pie={pie}
    />
  );
};

export default Navbar;
