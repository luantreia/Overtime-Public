import React from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { EquipoService, type Equipo } from '../services/equipoService';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { TabPanel, Tabs } from 'overtime-kit';
import { BackButton, LoadingSpinner } from '../../../shared/components';
import {
  EquipoHeader,
  EquipoPlantelTab,
  EquipoCalendarioTab,
  EquipoCompetenciasTab,
} from '../components';

const PESTANAS = [
  { id: 'plantel', label: 'Plantel' },
  { id: 'calendario', label: 'Calendario' },
  { id: 'competencias', label: 'Competencias' },
] as const;
type Pestana = (typeof PESTANAS)[number]['id'];

// Alto = pantalla − header − barra inferior (medidos por la barra de navegación) − padding del
// <main>. El mínimo devuelve el scroll de página en pantallas muy bajas (celular acostado).
const MARCO =
  'flex min-h-[26rem] h-[calc(100dvh-var(--alto-header,3.5rem)-var(--alto-barra-inferior,4rem)-1.5rem)] flex-col gap-2.5 lg:h-[calc(100dvh-var(--alto-header,4rem)-3rem)]';

const EquipoDetalle: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const pestana: Pestana = PESTANAS.find((p) => p.id === searchParams.get('tab'))?.id ?? 'plantel';
  // `replace`: la flecha de volver sale del equipo, no recorre las pestañas.
  const irA = (tab: Pestana) => setSearchParams((prev) => {
    const next = new URLSearchParams(prev);
    next.set('tab', tab);
    return next;
  }, { replace: true });

  const { data: equipo, isLoading: loading, error: equipoQueryError } = useQuery<Equipo>({
    queryKey: ['equipo', id],
    queryFn: () => {
      if (!id) throw new Error('ID de equipo no proporcionado');
      return EquipoService.getById(id);
    },
    enabled: !!id,
  });
  const error = equipoQueryError instanceof Error ? equipoQueryError.message : equipoQueryError ? String(equipoQueryError) : null;

  usePageTitle(equipo?.nombre, equipo ? {
    description: equipo.descripcion ||
      `${equipo.nombre}: equipo de dodgeball${equipo.pais ? ` de ${equipo.pais}` : ''}. Plantel, partidos, resultados y estadísticas.`,
    image: equipo.escudo || equipo.foto,
    jsonLd: {
      '@type': 'SportsTeam',
      name: equipo.nombre,
      sport: 'Dodgeball',
      logo: equipo.escudo,
      url: equipo.sitioWeb || undefined,
      sameAs: Object.values(equipo.redesSociales || {}).filter(Boolean),
    },
  } : {});

  const equipoId = equipo?._id || equipo?.id || id || '';

  if (loading) {
    return (
      <div className={`${MARCO} items-center justify-center`}>
        <LoadingSpinner message="Cargando detalles del equipo..." />
      </div>
    );
  }

  if (error || !equipo) {
    return (
      <div className={`${MARCO} items-center justify-center text-center`}>
        <p className="text-red-600">Error al cargar equipo: {error || 'No encontrado'}</p>
        <BackButton fallback="/equipos" label="Volver a la lista" className="min-h-[44px]" />
      </div>
    );
  }

  return (
    <div className={MARCO}>
      <EquipoHeader equipo={equipo} />

      <Tabs
        items={PESTANAS}
        value={pestana}
        onChange={irA}
        variante="segmentado"
        fullWidth
        idBase="equipo"
        aria-label="Secciones del equipo"
        className="shrink-0 [&>button]:px-1"
      />

      <TabPanel idBase="equipo" id={pestana} className="min-h-0 flex-1 focus:outline-none">
        {pestana === 'plantel' && <EquipoPlantelTab equipo={equipo} />}
        {pestana === 'calendario' && <EquipoCalendarioTab equipoId={equipoId} />}
        {pestana === 'competencias' && <EquipoCompetenciasTab equipo={equipo} equipoId={equipoId} />}
      </TabPanel>
    </div>
  );
};

export default EquipoDetalle;
