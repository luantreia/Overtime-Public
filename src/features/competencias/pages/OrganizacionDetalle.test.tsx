import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import OrganizacionDetalle from './OrganizacionDetalle';
import { OrganizacionService } from '../services/organizacionService';
import { CompetenciaService } from '../services/competenciaService';
import { AfiliacionService } from '../services/afiliacionService';
import { SedeService } from '../../sedes/services/sedeService';
import { PartidoService } from '../../partidos/services/partidoService';

jest.mock('react-leaflet', () => ({ MapContainer: () => null, TileLayer: () => null, Marker: () => null, Popup: () => null }));
jest.mock('../services/organizacionService', () => ({ OrganizacionService: { getById: jest.fn(), reportar: jest.fn() } }));
let mockUser: object | null = { id: 'u' };
jest.mock('../../../app/providers/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../services/afiliacionService', () => ({ AfiliacionService: { deOrganizacion: jest.fn(), agenda: jest.fn() } }));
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

const montar = (opciones: { ruta?: string; competencias?: unknown[]; organizacion?: object; afiliaciones?: object; agenda?: object; partidos?: (f: any) => unknown[]; cliente?: QueryClient } = {}) => {
  (OrganizacionService.getById as jest.Mock).mockResolvedValue({ id: 'org', nombre: 'Dodgeball BA', ...opciones.organizacion });
  (AfiliacionService.deOrganizacion as jest.Mock).mockResolvedValue({ afiliadoA: [], equipos: [], organizaciones: [], ...opciones.afiliaciones });
  (AfiliacionService.agenda as jest.Mock).mockResolvedValue({ semanales: [], eventos: [], sedes: [], ...opciones.agenda });
  (CompetenciaService.getAll as jest.Mock).mockResolvedValue(opciones.competencias ?? LIGAS);
  (SedeService.getAll as jest.Mock).mockResolvedValue([
    { id: 's1', nombre: 'Club Moran' }, { id: 's2', nombre: 'Sede ajena' }, { id: 's3', nombre: 'Sede propia', organizacion: { _id: 'org' } },
  ]);
  (PartidoService.getAll as jest.Mock).mockReset().mockImplementation(async (f) => (opciones.partidos ?? (() => []))(f));
  render(
    <QueryClientProvider client={opciones.cliente ?? new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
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

it('sin partidos, el calendario muestra las actividades y su detalle', async () => {
  const diaSemana = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][new Date().getDay()];
  montar({ ruta: '/organizaciones/org?tab=calendario', competencias: [], agenda: { semanales: [{ _id: 'a', nombre: 'LOD Moran', tipo: 'lod', diaSemana, horaInicio: '23:00', horaFin: '01:00', de: 'Club Social Moran' }] } });
  fireEvent.click((await screen.findAllByRole('button', { name: /LOD Moran/ }))[0]);
  expect(screen.getByText(/^Agenda del/)).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Todas las semanas' })).toBeTruthy();
  expect(screen.getByText('De Club Social Moran')).toBeTruthy();
  expect(PartidoService.getAll).not.toHaveBeenCalled();
});

it('con varias en el día dice cuántas, y al abrirlo cada una muestra su detalle', async () => {
  const diaSemana = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][new Date().getDay()];
  const a = (id: string, horaInicio: string, horaFin: string, de: string) => ({ _id: id, nombre: 'Entrenamiento', tipo: 'recreativo', abiertoA: 'cualquiera', diaSemana, horaInicio, horaFin, de, descripcion: `Detalle ${id}` });
  montar({ ruta: '/organizaciones/org?tab=calendario', competencias: [], agenda: { semanales: [a('1', '19:00', '21:00', 'Brown'), a('2', '20:00', '21:30', 'Newells')] } });
  fireEvent.click((await screen.findAllByRole('button', { name: /2 actividades/ }))[0]);
  expect(screen.getByText('Detalle 1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /20:00 a 21:30.*Newells/ }));
  expect(screen.getByText('Detalle 2')).toBeTruthy();
  expect(screen.queryByText('Detalle 1')).toBeNull();
  expect(screen.getByRole('link', { name: /^Quiero ir el/ }).getAttribute('href')).toMatch(/^\/quiero-jugar\?actividad=2&dia=\d{4}-\d\d-\d\d$/);
});

it('las afiliaciones dicen de dónde viene cada una', async () => {
  montar({ afiliaciones: {
    afiliadoA: [{ _id: 'arg', nombre: 'Dodgeball Argentina', imagen: null }],
    equipos: [{ _id: 'e1', nombre: 'Osos', imagen: null, via: 'Club Moran' }, { _id: 'e2', nombre: 'Directos', imagen: null, via: null }],
  } });
  const boton = await screen.findByRole('button', { name: 'Afiliaciones' });
  fireEvent.click(boton);
  expect(screen.getByRole('link', { name: /Dodgeball Argentina/ }).getAttribute('href')).toBe('/organizaciones/arg');
  expect(screen.getByRole('link', { name: /Osos/ }).textContent).toContain('Por Club Moran');
  expect(screen.queryByText(/Organizaciones afiliadas/)).toBeNull();
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(boton).toHaveFocus());
});

it('sin afiliaciones no aparece el botón', async () => {
  montar();
  await screen.findByRole('heading', { name: 'Dodgeball BA' });
  expect(screen.queryByRole('button', { name: 'Afiliaciones' })).toBeNull();
});

it('las actividades se abren en un panel y dicen de qué afiliado son', async () => {
  montar({ agenda: { semanales: [{ _id: 'a', nombre: 'LOD Moran', tipo: 'lod', diaSemana: 'viernes', horaInicio: '23:00', horaFin: '01:00', descripcion: 'Traer agua', abiertoA: 'inscriptos', sede: { _id: 's1', nombre: 'Club Moran' }, de: 'Club Social Moran' }] } });
  const boton = await screen.findByRole('button', { name: /Actividades \(1\)/ });
  fireEvent.click(boton);
  expect(screen.getByText('De Club Social Moran')).toBeTruthy();
  expect(screen.getByText('Viernes 23:00 a 01:00')).toBeTruthy();
  expect(screen.getByText('Traer agua')).toBeTruthy();
  expect(screen.getByText('Hay que anotarse antes')).toBeTruthy();
  expect(screen.queryByRole('link', { name: /Quiero ir/ })).toBeNull();
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(boton).toHaveFocus());
});

it('en Sedes suma las de los afiliados, con su origen', async () => {
  montar({ ruta: '/organizaciones/org?tab=sedes', agenda: { sedes: [{ _id: 's1', de: 'Club Social Moran' }] } });
  await screen.findByText('Club Moran');
  expect(screen.getByText(/De Club Social Moran/)).toBeTruthy();
  expect(screen.queryByText('Sede ajena')).toBeNull();
});

it('una nueva lo dice y se puede reportar', async () => {
  (OrganizacionService.reportar as jest.Mock).mockResolvedValue(undefined);
  montar({ organizacion: { nueva: true } });
  fireEvent.click(await screen.findByRole('button', { name: /Nueva/ }));
  expect(screen.getByRole('button', { name: 'Reportar' })).toBeDisabled();
  fireEvent.click(screen.getByLabelText('No existe'));
  fireEvent.click(screen.getByRole('button', { name: 'Reportar' }));
  await screen.findByText(/recibimos tu reporte/);
  expect(OrganizacionService.reportar).toHaveBeenCalledWith('org', 'no-existe');
});

it('sin cuenta, para reportar primero hay que entrar', async () => {
  mockUser = null;
  montar({ organizacion: { nueva: true } });
  fireEvent.click(await screen.findByRole('button', { name: /Nueva/ }));
  expect(screen.getByRole('link', { name: 'Entrá con tu cuenta' })).toHaveAttribute('href', '/login?redirect=/organizaciones/org');
  mockUser = { id: 'u' };
});

it('una reconocida no lleva la marca', async () => {
  montar();
  await screen.findByText('Dodgeball BA');
  expect(screen.queryByRole('button', { name: /Nueva/ })).toBeNull();
});

it('si falla la actualización de fondo, sigue mostrando lo que ya tenía', async () => {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  montar({ cliente, partidos: () => [partido('a', 'programado', 'Cercano')] });
  await screen.findByText('Cercano');
  [OrganizacionService.getById, CompetenciaService.getAll, PartidoService.getAll].forEach((m) => (m as jest.Mock).mockRejectedValue(new Error('dormido')));
  await act(async () => { await cliente.refetchQueries(); });
  await waitFor(() => expect(cliente.getQueryState(['organizacion', 'org'])?.status).toBe('error'));
  expect(screen.getByText('Cercano')).toBeTruthy();
  expect(screen.queryByText('No se pudo cargar la organización.')).toBeNull();
});
