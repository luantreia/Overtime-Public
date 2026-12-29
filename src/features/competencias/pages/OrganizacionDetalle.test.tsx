import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import OrganizacionDetalle from './OrganizacionDetalle';
import { OrganizacionService } from '../services/organizacionService';
import { CompetenciaService } from '../services/competenciaService';
import { SedeService } from '../../sedes/services/sedeService';
import { PartidoService } from '../../partidos/services/partidoService';

jest.mock('react-leaflet', () => ({ MapContainer: () => null, TileLayer: () => null, Marker: () => null, Popup: () => null }));
jest.mock('../../../app/providers/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false }) }));
jest.mock('../services/organizacionService', () => ({ OrganizacionService: { getById: jest.fn() } }));
jest.mock('../services/competenciaService', () => ({ CompetenciaService: { getAll: jest.fn() } }));
jest.mock('../../sedes/services/sedeService', () => ({ SedeService: { getAll: jest.fn() } }));
jest.mock('../../partidos/services/partidoService', () => ({ PartidoService: { getAll: jest.fn() } }));

const LIGAS = [
  { id: 'c1', nombre: 'Liga Foam Dodgeball BA', estado: 'en_curso', organizacion: { _id: 'org' } },
  { id: 'c2', nombre: 'Copa vieja', estado: 'finalizada', organizacion: { _id: 'org' } },
  { id: 'x', nombre: 'Liga ajena', estado: 'en_curso', organizacion: { _id: 'otra' } },
];
const partido = (id: string, estado: string, local: string, extra = {}) => ({
  _id: id, estado, fecha: '2030-03-10T23:00:00.000Z', equipoLocal: { nombre: local }, equipoVisitante: { nombre: 'Rival' }, ...extra,
});

const montar = (opciones: { ruta?: string; competencias?: unknown[]; partidos?: (f: any) => unknown[] } = {}) => {
  (OrganizacionService.getById as jest.Mock).mockResolvedValue({ id: 'org', nombre: 'Dodgeball BA' });
  (CompetenciaService.getAll as jest.Mock).mockResolvedValue(opciones.competencias ?? LIGAS);
  (SedeService.getAll as jest.Mock).mockResolvedValue([
    { id: 's1', nombre: 'Club Moran' }, { id: 's2', nombre: 'Sede ajena' }, { id: 's3', nombre: 'Sede propia', organizacion: { _id: 'org' } },
  ]);
  (PartidoService.getAll as jest.Mock).mockReset().mockImplementation(async (f) => (opciones.partidos ?? (() => []))(f));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[opciones.ruta ?? '/organizaciones/org']}>
        <Routes><Route path="/organizaciones/:id" element={<OrganizacionDetalle />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

it('muestra los próximos del más cercano al más lejano, sin bajar el historial', async () => {
  montar({ partidos: () => [
    partido('lejos', 'programado', 'Lejano', { fecha: '2030-05-01T23:00:00.000Z' }),
    partido('cerca', 'programado', 'Cercano'),
  ] });
  await screen.findByText('Cercano');
  expect(screen.getByRole('heading', { name: 'Próximos partidos' })).toBeTruthy();
  const enlaces = screen.getAllByRole('link').map((l) => l.getAttribute('href')).filter((h) => h?.startsWith('/partidos/'));
  expect(enlaces).toEqual(['/partidos/cerca', '/partidos/lejos']);
  expect(PartidoService.getAll).toHaveBeenCalledTimes(1);
  expect(PartidoService.getAll).toHaveBeenCalledWith(expect.objectContaining({ competencia: ['c1', 'c2'], confiables: 'true' }));
  expect(screen.getByText('Liga Foam')).toBeTruthy();
  expect(screen.queryByText('Liga ajena')).toBeNull();
  expect(screen.getByRole('link', { name: 'Ingresar' }).getAttribute('href')).toBe('/login?redirect=%2Forganizaciones%2Forg');
});

it('sin próximos muestra los últimos resultados', async () => {
  montar({ partidos: (f) => (f.estado === 'finalizado' ? [partido('r', 'finalizado', 'Ganador', { marcadorLocal: 5, marcadorVisitante: 2 })] : []) });
  await screen.findByText('Ganador');
  expect(screen.getByRole('heading', { name: 'Últimos resultados' })).toBeTruthy();
  expect(screen.getByText('5 - 2')).toBeTruthy();
});

it('sin competencias no pide partidos: el listado sin filtro traería los de todos', async () => {
  montar({ competencias: [] });
  await screen.findByText('Todavía no hay partidos con fecha.');
  fireEvent.click(screen.getByRole('tab', { name: 'Calendario' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Ligas' }));
  await screen.findByText('Esta organización todavía no tiene competencias.');
  expect(PartidoService.getAll).not.toHaveBeenCalled();
});

it('en Sedes van las propias y aquellas donde se jugó, no las ajenas', async () => {
  montar({ ruta: '/organizaciones/org?tab=sedes', partidos: () => [partido('p', 'finalizado', 'A', { sede: { _id: 's1', nombre: 'Club Moran' } })] });
  await screen.findByText('Club Moran');
  expect(screen.getByText('Sede propia')).toBeTruthy();
  expect(screen.getByText(/1 partido · Ubicación sin cargar/)).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Sede ajena')).toBeNull());
});

it('el calendario abre en el mes del próximo partido', async () => {
  montar({ ruta: '/organizaciones/org?tab=calendario', partidos: () => [partido('p', 'programado', 'A')] });
  await screen.findByRole('heading', { name: 'Marzo 2030' });
});
