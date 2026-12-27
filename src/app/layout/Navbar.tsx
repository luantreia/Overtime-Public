import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDownIcon, HomeIcon, TrophyIcon, ChartBarIcon, TvIcon, Bars3Icon } from '@heroicons/react/24/outline';
import { useAuth } from '../providers/AuthContext';

const LOD_LINKS = [
  { to: '/lod', label: '¿Qué es LoD?' },
  { to: '/ranking', label: 'Ranking Global' },
];

const LOD_PATHS = ['/ranking', '/lod'];

/**
 * Navegación principal = los pilares de la home + Inicio: Inicio, Competencias, Ranking, TV.
 * Todo lo demás va en "Más" (desplegable en escritorio, hoja desde abajo en celular).
 */
const PRINCIPALES = [
  { to: '/', label: 'Inicio', Icon: HomeIcon, end: true },
  { to: '/ranking', label: 'Ranking', Icon: ChartBarIcon, end: false },
  { to: '/competencias', label: 'Competencias', Icon: TrophyIcon, end: false },
  { to: '/tv', label: 'TV', Icon: TvIcon, end: false },
];

// Secundarias: dentro de "Más".
const links = [
  { to: '/empezar', label: 'Cómo empezar' },
  { to: '/partidos', label: 'Partidos' },
  { to: '/jugadores', label: 'Jugadores' },
  { to: '/equipos', label: 'Equipos' },
  { to: '/sedes', label: 'Sedes' },
  { to: '/como-se-juega', label: 'Cómo se juega' },
  { to: '/reglamento', label: 'Reglamento' },
];

// Barra inferior mobile: las mismas principales (4) + "Más".
const BOTTOM_LINKS = PRINCIPALES;

const Navbar: React.FC = () => {
  const { isAuthenticated, user, isLoading } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isLoDOpen, setIsLoDOpen] = useState(false);
  const [isMobileLoDOpen, setIsMobileLoDOpen] = useState(false);
  const location = useLocation();
  const lodRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const masRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const bottomNavRef = useRef<HTMLElement>(null);

  // Publica la altura REAL del header y de la barra inferior como variables CSS
  // (--alto-header, --alto-barra-inferior) para que <main> y las páginas de "una sola vista"
  // no dependan de números estimados a mano. Ver docs/expedientes/2026-12-22-franja-vacia-barra-inferior.md.
  useEffect(() => {
    const root = document.documentElement;
    const medir = () => {
      root.style.setProperty('--alto-header', `${headerRef.current?.offsetHeight ?? 0}px`);
      // offsetHeight es 0 cuando la barra está oculta (lg:hidden): en escritorio no reserva nada.
      root.style.setProperty('--alto-barra-inferior', `${bottomNavRef.current?.offsetHeight ?? 0}px`);
    };
    medir();
    const ro = new ResizeObserver(medir);
    if (headerRef.current) ro.observe(headerRef.current);
    if (bottomNavRef.current) ro.observe(bottomNavRef.current);
    window.addEventListener('resize', medir);
    return () => { ro.disconnect(); window.removeEventListener('resize', medir); };
  }, []);

  // Cierre explícito (Escape, botón Cerrar, fondo): devuelve el foco a "Más".
  // Al navegar no se devuelve: de eso se encarga RouteFocus.
  const cerrarMenu = () => {
    setIsMenuOpen(false);
    masRef.current?.focus();
  };

  const isLoDActive = LOD_PATHS.some(p => location.pathname.startsWith(p));
  // "Más" se marca activo si estás en alguna de sus secciones (no en las principales).
  const masActivo =
    links.some((l) => location.pathname.startsWith(l.to)) ||
    ['/perfil', '/solicitudes', '/login', '/register'].some((p) => location.pathname.startsWith(p)) ||
    LOD_PATHS.some((p) => p !== '/ranking' && location.pathname.startsWith(p));

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  // Focus trap del panel "Más": al abrir enfoca el primer control, Tab/Shift+Tab ciclan adentro.
  useEffect(() => {
    if (!isMenuOpen) return;
    const panel = panelRef.current;
    const focusables = () =>
      Array.from(panel?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []);
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrarMenu();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const els = focusables();
      if (els.length === 0) return;
      const first = els[0];
      const last = els[els.length - 1];
      const dentro = panel.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !dentro)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !dentro)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMenuOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (lodRef.current && !lodRef.current.contains(e.target as Node)) {
        setIsLoDOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <>
    <header ref={headerRef} className="sticky top-0 z-50 border-b border-slate-200 bg-white/70 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2 sm:px-6 sm:py-4">
        <NavLink to="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
          <img src="/logo.png" alt="Overtime Logo" className="h-8 w-auto sm:h-10" />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-slate-900">Overtime Dodgeball</p>
            <p className="text-2xs text-muted sm:text-xs">El dodgeball, en un solo lugar.</p>
          </div>
        </NavLink>


        {/* Nav desktop */}
        <nav className="hidden flex-1 items-center justify-end gap-2 text-sm font-medium text-slate-600 lg:flex">
          {PRINCIPALES.map(({ to, label, end, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={label}
              // Sólo ícono y mismo ancho para las cinco: mismo peso visual. El nombre, para lectores y tooltip.
              className={({ isActive }) =>
                `flex w-14 items-center justify-center rounded-lg py-2 transition-colors ${
                  isActive ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100'
                }`
              }
            >
              <Icon className="h-6 w-6" aria-hidden="true" />
              <span className="sr-only">{label}</span>
            </NavLink>
          ))}

          {/* "Más": secciones secundarias + el circuito ranked (LoD). */}
          <div className="relative" ref={lodRef}>
            <button
              onClick={() => setIsLoDOpen((v) => !v)}
              aria-expanded={isLoDOpen}
              title="Más"
              className={`flex w-14 items-center justify-center rounded-lg py-2 transition-colors ${
                masActivo || isLoDOpen ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100'
              }`}
            >
              <Bars3Icon className="h-6 w-6" aria-hidden="true" />
              <span className="sr-only">Más</span>
            </button>
            {isLoDOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 w-60 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                {links.map(({ to, label }) => (
                  <NavLink
                    key={to}
                    to={to}
                    onClick={() => setIsLoDOpen(false)}
                    className={({ isActive }) =>
                      `block px-4 py-2 text-sm transition-colors ${
                        isActive ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-700 hover:bg-slate-50'
                      }`
                    }
                  >
                    {label}
                  </NavLink>
                ))}
                <p className="mt-1 border-t border-slate-100 px-4 pb-1 pt-2 text-2xs font-bold uppercase tracking-wider text-muted">Ranked</p>
                {LOD_LINKS.filter((l) => l.to !== '/ranking').map(({ to, label }) => (
                  <NavLink
                    key={to}
                    to={to}
                    onClick={() => setIsLoDOpen(false)}
                    className={({ isActive }) =>
                      `block px-4 py-2 text-sm transition-colors ${
                        isActive ? 'bg-brand-50 font-medium text-brand-700' : 'text-slate-700 hover:bg-slate-50'
                      }`
                    }
                  >
                    {label}
                  </NavLink>
                ))}

                {/* Cuenta: igual que en el celular, dentro de "Más". */}
                <div className="mt-1 border-t border-slate-100 px-2 pt-2">
                  {isLoading ? (
                    <div className="mx-2 h-9 animate-pulse rounded-lg bg-slate-200" />
                  ) : isAuthenticated ? (
                    <>
                      <NavLink
                        to="/perfil"
                        onClick={() => setIsLoDOpen(false)}
                        className="block truncate rounded-lg px-2 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        {user?.nombre || 'Perfil'}
                      </NavLink>
                      <NavLink
                        to="/solicitudes"
                        onClick={() => setIsLoDOpen(false)}
                        className="block rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-slate-50"
                      >
                        Mis Solicitudes
                      </NavLink>
                    </>
                  ) : (
                    <div className="flex gap-2 pb-1">
                      <NavLink
                        to="/login"
                        onClick={() => setIsLoDOpen(false)}
                        className="flex-1 rounded-lg border border-slate-200 px-2 py-2 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Iniciar sesión
                      </NavLink>
                      <NavLink
                        to="/register"
                        onClick={() => setIsLoDOpen(false)}
                        className="flex-1 rounded-lg bg-brand-600 px-2 py-2 text-center text-sm font-medium text-white hover:bg-brand-700"
                      >
                        Registrarse
                      </NavLink>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </nav>

      </div>
    </header>

    <nav
      ref={bottomNavRef}
      aria-label="Navegación rápida"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="grid grid-cols-5">
        {BOTTOM_LINKS.map(({ to, label, Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              title={label}
              // Sólo ícono: el nombre queda para lectores de pantalla (sr-only) y como tooltip.
              className={({ isActive }) =>
                `flex items-center justify-center py-3 ${isActive ? 'text-brand-600' : 'text-slate-600'}`
              }
            >
              <Icon className="h-6 w-6" aria-hidden="true" />
              <span className="sr-only">{label}</span>
            </NavLink>
          </li>
        ))}
        <li>
          <button
            type="button"
            ref={masRef}
            onClick={() => (isMenuOpen ? cerrarMenu() : setIsMenuOpen(true))}
            aria-expanded={isMenuOpen}
            aria-controls="menu-mas"
            title="Más"
            className={`flex w-full items-center justify-center py-3 ${isMenuOpen ? 'text-brand-600' : 'text-slate-600'}`}
          >
            <Bars3Icon className="h-6 w-6" aria-hidden="true" />
            <span className="sr-only">Más</span>
          </button>
        </li>
      </ul>
    </nav>

          {/* Menú móvil */}
          {isMenuOpen && (
            <>
              {/* Fondo para cerrar con el mouse/toque. Con teclado se cierra con Escape o con el botón Cerrar,
                  así que no hace falta que esto sea interactivo (y no debe recibir foco). */}
              {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
              <div
                aria-hidden="true"
                className="fixed inset-0 z-40 bg-slate-900/30 lg:hidden"
                onClick={cerrarMenu}
              />
              <div ref={panelRef} id="menu-mas" role="dialog" aria-modal="true" aria-label="Más secciones" className="fixed inset-x-0 bottom-0 z-40 max-h-[75vh] overflow-y-auto rounded-t-2xl bg-white px-4 pt-2 pb-[calc(4.5rem+env(safe-area-inset-bottom))] shadow-2xl lg:hidden">
                <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-slate-300" aria-hidden="true" />
                <div className="mb-2 flex justify-end">
                  <button type="button" onClick={cerrarMenu} className="rounded-md px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-100">
                    Cerrar
                  </button>
                </div>
                <div className="flex flex-col gap-2">
                  {/* LoD expandable en móvil */}
                  <div>
                    <button
                      onClick={() => setIsMobileLoDOpen((v) => !v)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 transition-colors ${
                        isLoDActive ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100'
                      }`}
                    >
                      <span>Ranked</span>
                      <ChevronDownIcon className={`h-3.5 w-3.5 transition-transform duration-150 ${isMobileLoDOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isMobileLoDOpen && (
                      <div className="mt-1 ml-3 flex flex-col gap-1 border-l-2 border-brand-200 pl-3">
                        {LOD_LINKS.map(({ to, label }) => (
                          <NavLink
                            key={to}
                            to={to}
                            className={({ isActive }) =>
                              `rounded-lg px-3 py-2 text-sm transition-colors ${
                                isActive ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100'
                              }`
                            }
                            onClick={() => setIsMenuOpen(false)}
                          >
                            {label}
                          </NavLink>
                        ))}
                      </div>
                    )}
                  </div>

                  {links.map(({ to, label }) => (
                    <NavLink
                      key={to}
                      to={to}
                      className={({ isActive }) =>
                        `rounded-lg px-3 py-2 transition-colors ${
                          isActive ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100'
                        }`
                      }
                      onClick={() => setIsMenuOpen(false)}
                    >
                      {label}
                    </NavLink>
                  ))}

                  {isLoading ? (
                    <div className="h-9 w-24 animate-pulse rounded-lg bg-slate-200"></div>
                  ) : isAuthenticated ? (
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <NavLink
                        to="/solicitudes"
                        className={({ isActive }) =>
                          `rounded-lg px-3 py-2 transition-colors ${
                            isActive ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100'
                          }`
                        }
                        onClick={() => setIsMenuOpen(false)}
                      >
                        Mis Solicitudes
                      </NavLink>
                      <NavLink
                        to="/perfil"
                        className={({ isActive }) =>
                          `rounded-lg px-3 py-2 transition-colors ${
                            isActive ? 'bg-brand-100 text-brand-700' : 'hover:bg-slate-100'
                          }`
                        }
                        onClick={() => setIsMenuOpen(false)}
                      >
                        {user?.nombre || 'Perfil'}
                      </NavLink>
                    </div>
                  ) : (
                    <div className="mt-2 flex items-center gap-3">
                      <NavLink
                        to="/login"
                        className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
                        onClick={() => setIsMenuOpen(false)}
                      >
                        Iniciar sesión
                      </NavLink>
                      <NavLink
                        to="/register"
                        className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-brand-700"
                        onClick={() => setIsMenuOpen(false)}
                      >
                        Registrarse
                      </NavLink>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
    </>
  );
};

export default Navbar;
