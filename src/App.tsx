import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import Navbar from './app/layout/Navbar';
import { RouteFocus } from './app/layout/RouteFocus';
import ProtectedRoute from './app/routes/ProtectedRoute';
import { FeatureFlagsProvider } from './shared/config/featureFlags';
import ErrorBoundary from './shared/components/ui/Error/ErrorBoundary';
import FeedbackWidget from './shared/components/FeedbackWidget';
import AvisoMedicion from './features/privacidad/components/AvisoMedicion';
import { minijuegosRoutes } from './features/minijuegos/routes';

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Lo guardado se muestra al instante, y si tiene más de un minuto se actualiza de fondo al
      // entrar o al volver a la pestaña. Con 24 horas no se veía lo nuevo ni recargando.
      staleTime: 1000 * 60,
      gcTime: 1000 * 60 * 60 * 24 * 7, // 7 days
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});

// Configure Persister (LocalStorage)
const persister = createSyncStoragePersister({
  storage: window.localStorage,
});

/**
 * Invalida la caché persistida cuando cambia la forma de los datos guardados.
 *
 * La caché de react-query vive en localStorage y sobrevive a los deploys (el chequeo de
 * APP_VERSION de index.tsx solo limpia el Cache API, no localStorage). Si una query cambia de
 * forma —por ejemplo de `useQuery` a `useInfiniteQuery`, que guarda `{ pages, pageParams }` en
 * vez de un array— la entrada vieja se hidrata igual y rompe el render.
 *
 * Subir este valor descarta la caché una sola vez por usuario. Hay que subirlo cada vez que
 * cambie la forma de lo que devuelve una query cacheada.
 */
const CACHE_BUSTER = 'v2-historial-paginado';

// Lazy load components
const LandingPage = lazy(() => import('./features/dashboard/pages/LandingPage'));
const Jugadores = lazy(() => import('./features/jugadores/pages/Jugadores'));
const JugadorDetalle = lazy(() => import('./features/jugadores/pages/JugadorDetalle'));
const Equipos = lazy(() => import('./features/equipos/pages/Equipos'));
const EquipoDetalle = lazy(() => import('./features/equipos/pages/EquipoDetalle'));
const Competencias = lazy(() => import('./features/competencias/pages/Competencias'));
const CompetenciaDetalle = lazy(() => import('./features/competencias/pages/CompetenciaDetalle'));
const CertamenDetalle = lazy(() => import('./features/competencias/pages/CertamenDetalle'));
const OrganizacionDetalle = lazy(() => import('./features/competencias/pages/OrganizacionDetalle'));
const SedesMapa = lazy(() => import('./features/sedes/pages/SedesMapa'));
const SedeDetalle = lazy(() => import('./features/sedes/pages/SedeDetalle'));
const Partidos = lazy(() => import('./features/partidos/pages/Partidos'));
const PartidoDetalle = lazy(() => import('./features/partidos/pages/PartidoDetalle'));
const TvPage = lazy(() => import('./features/tv/pages/TvPage'));
const RankingGlobal = lazy(() => import('./features/leagueofdodgeball/pages/RankingGlobalPage'));
const LoDLanding = lazy(() => import('./features/leagueofdodgeball/pages/LoDLandingPage'));
const SolicitudesPage = lazy(() => import('./features/solicitudes/pages/SolicitudesPage'));
const Perfil = lazy(() => import('./features/perfil/pages/PerfilPage'));
const LoginPage = lazy(() => import('./features/auth/pages/LoginPage'));
const OlvidePasswordPage = lazy(() => import('./features/auth/pages/OlvidePasswordPage'));
const ResetPasswordPage = lazy(() => import('./features/auth/pages/ResetPasswordPage'));
const VerificarEmailPage = lazy(() => import('./features/auth/pages/VerificarEmailPage'));
const RegisterPage = lazy(() => import('./features/auth/pages/RegisterPage'));
// El canje se mudó a Overtime-Manager. Esto sólo redirige las invitaciones ya enviadas.
const ClaimRedirect = lazy(() => import('./features/auth/pages/ClaimRedirect'));
const NotFoundPage = lazy(() => import('./features/error/pages/NotFoundPage'));
const ComoSeJuegaPage = lazy(() => import('./features/reglas/pages/ComoSeJuegaPage'));
const ReglamentoPage = lazy(() => import('./features/reglas/pages/ReglamentoPage'));
const ReglasPage = lazy(() => import('./features/reglas/pages/ReglasPage'));
const Mundial2026Page = lazy(() => import('./features/mundial/pages/Mundial2026Page'));
const PrivacidadPage = lazy(() => import('./features/privacidad/pages/PrivacidadPage'));
const QuieroJugarPage = lazy(() => import('./features/quieroJugar/pages/QuieroJugarPage'));
const EmpezarPage = lazy(() => import('./features/ecosistema/pages/EmpezarPage'));

const App: React.FC = () => (
  <PersistQueryClientProvider 
    client={queryClient} 
    persistOptions={{ persister, buster: CACHE_BUSTER }}
  >
    <FeatureFlagsProvider>
    <div className="App">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Saltar al contenido
      </a>
      <RouteFocus targetId="contenido" />
      <Navbar />
      <main id="contenido" tabIndex={-1} className="mx-auto max-w-6xl px-4 pt-6 pb-[var(--alto-barra-inferior,4rem)] lg:pb-6 focus:outline-none">
        <ErrorBoundary>
        <Suspense fallback={<div className="flex min-h-dvh items-center justify-center"><div className="text-center"><div className="mb-4 h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600 mx-auto"></div><p className="text-slate-600">Cargando...</p></div></div>}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/olvide-password" element={<OlvidePasswordPage />} />
            <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
            <Route path="/verificar-email/:token" element={<VerificarEmailPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/claim/:token" element={<ClaimRedirect />} />
            <Route path="/jugadores" element={<Jugadores />} />
            <Route path="/jugadores/:id" element={<JugadorDetalle />} />
            <Route path="/equipos" element={<Equipos />} />
            <Route path="/equipos/:id" element={<EquipoDetalle />} />
            <Route path="/competencias" element={<Competencias />} />
            <Route path="/competencias/:id" element={<CompetenciaDetalle />} />
            <Route path="/certamenes/:id" element={<CertamenDetalle />} />
            <Route path="/organizaciones/:id" element={<OrganizacionDetalle />} />
            <Route path="/sedes" element={<SedesMapa />} />
            <Route path="/sedes/:id" element={<SedeDetalle />} />
            <Route path="/partidos" element={<Partidos />} />
            <Route path="/partidos/:id" element={<PartidoDetalle />} />
            <Route path="/tv" element={<TvPage />} />
            <Route path="/como-se-juega" element={<ComoSeJuegaPage />} />
            <Route path="/reglamento" element={<ReglamentoPage />} />
            <Route path="/reglas-dodgeball" element={<ReglasPage />} />
            <Route path="/mundial-2026" element={<Mundial2026Page />} />
            <Route path="/en/world-championship-2026" element={<Mundial2026Page idioma="en" />} />
            <Route path="/privacidad" element={<PrivacidadPage />} />
            <Route path="/en/privacy" element={<PrivacidadPage idioma="en" />} />
            <Route path="/empezar" element={<EmpezarPage />} />
            <Route path="/quiero-jugar" element={<QuieroJugarPage />} />
            
            {minijuegosRoutes.map(({ path, element }) => (
              <Route key={path} path={path} element={element} />
            ))}

            <Route path="/ranking" element={<RankingGlobal />} />
            <Route path="/lod" element={<LoDLanding />} />


            <Route path="/solicitudes" element={
              <ProtectedRoute>
                <SolicitudesPage />
              </ProtectedRoute>
            } />
            <Route path="/perfil" element={
              <ProtectedRoute>
                <Perfil />
              </ProtectedRoute>
            } />
            <Route path="/notificaciones" element={<Navigate to="/solicitudes" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
    </div>
      <FeedbackWidget />
      <AvisoMedicion />
    </FeatureFlagsProvider>
  </PersistQueryClientProvider>
);export default App;
