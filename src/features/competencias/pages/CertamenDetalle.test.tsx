import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { axe } from 'jest-axe';
import CertamenDetalle from './CertamenDetalle';
import Competencias from './Competencias';
import CategoriasCertamen from '../components/CategoriasCertamen';
import { CertamenService, type Certamen } from '../services/certamenService';
import { CompetenciaService } from '../services/competenciaService';
import { agruparCompetencias } from '../utils/agruparCompetencias';

jest.mock('react-leaflet', () => ({ MapContainer: () => null, TileLayer: () => null, Marker: () => null, Popup: () => null }));
jest.mock('../services/certamenService', () => ({ ...jest.requireActual('../services/certamenService'), CertamenService: { getById: jest.fn() } }));
jest.mock('../services/competenciaService', () => ({ CompetenciaService: { getAll: jest.fn() } }));

const cat = (competencia: string, modalidad: string, categoria: string, temporada: string, extra = {}) => ({ competencia, modalidad, categoria, temporada, ganador: null, equipos: 0, ...extra });
const nacional: Certamen = {
  _id: 'n', nombre: 'Torneo Nacional', organizacion: { _id: 'arg', nombre: 'Dodgeball Argentina' },
  categorias: [{ _id: 'fm', nombre: 'x', modalidad: 'Foam', categoria: 'Masculino' }, { _id: 'cm', nombre: 'y', modalidad: 'Cloth', categoria: 'Mixto' }],
  ediciones: [
    { _id: 'e27', nombre: '2027', fechaInicio: '2027-10-08T00:00:00.000Z', fechaFin: null, estado: 'proxima', categorias: [cat('fm', 'Foam', 'Masculino', 't1', { equipos: 8 }), cat('cm', 'Cloth', 'Mixto', 't2')] },
    { _id: 'e25', nombre: '2025', fechaInicio: '2025-11-21T00:00:00.000Z', fechaFin: '2025-11-23T00:00:00.000Z', estado: 'finalizada', categorias: [cat('fm', 'Foam', 'Masculino', 't3', { ganador: { _id: 'o', nombre: 'Osos' } })] },
  ],
};
const montar = (ruta: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/certamenes/:id" element={<CertamenDetalle />} />
        <Route path="/competencias" element={<Competencias />} />
      </Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

it('muestra la última edición y, al elegir otra, sus categorías con el campeón', async () => {
  (CertamenService.getById as jest.Mock).mockResolvedValue(nacional);
  const { container } = montar('/certamenes/n');
  expect(await screen.findByRole('link', { name: 'Foam Masculino' })).toHaveAccessibleDescription('8 equipos');
  expect(screen.getByRole('link', { name: 'Cloth Mixto' })).toHaveAccessibleDescription('Equipos a confirmar');
  expect((await axe(container)).violations).toEqual([]);
  fireEvent.change(screen.getByLabelText('Edición'), { target: { value: 'e25' } });
  const foam = screen.getByRole('link', { name: 'Foam Masculino' });
  expect(foam).toHaveAccessibleDescription(/Campeón.*Osos/);
  expect(foam).toHaveAttribute('href', '/competencias/fm?temporada=t3&tab=resultados');
  expect(screen.queryByRole('link', { name: 'Cloth Mixto' })).toBeNull();
});

it('dice quién fue la anfitriona, sólo en la edición que la tuvo', async () => {
  const [e27, e25] = nacional.ediciones;
  (CertamenService.getById as jest.Mock).mockResolvedValue({ ...nacional, ediciones: [e27, { ...e25, anfitrionas: [{ _id: 'cba', nombre: 'Dodgeball Córdoba' }] }] });
  const { container } = montar('/certamenes/n');
  await screen.findByRole('link', { name: 'Foam Masculino' });
  expect(screen.queryByText(/Anfitriona/)).toBeNull();
  fireEvent.change(screen.getByLabelText('Edición'), { target: { value: 'e25' } });
  expect(screen.getByRole('link', { name: 'Dodgeball Córdoba' })).toHaveAttribute('href', '/organizaciones/cba');
  expect((await axe(container)).violations).toEqual([]);
});

it('en la lista cada certamen es una fila, y se encuentra por cualquiera de sus categorías', async () => {
  const certamen = { _id: 'n', nombre: 'Torneo Nacional' };
  const organizacion = { _id: 'arg', nombre: 'Dodgeball Argentina' };
  (CompetenciaService.getAll as jest.Mock).mockResolvedValue([
    { id: 'fm', nombre: 'Nacional Foam Masculino', estado: 'finalizada', certamen, organizacion },
    { id: 'cm', nombre: 'Nacional Cloth Mixto', estado: 'en_curso', certamen, organizacion },
    { id: 's', nombre: 'Copa suelta', modalidad: 'Foam', categoria: 'Libre', estado: 'finalizada', organizacion },
  ]);
  montar('/competencias');
  expect(await screen.findByRole('link', { name: /Torneo Nacional.*En curso/ })).toHaveAttribute('href', '/certamenes/n');
  expect(screen.getByRole('link', { name: /Copa suelta/ })).toHaveAttribute('href', '/competencias/s');
  expect(screen.queryByText('Nacional Foam Masculino')).toBeNull();
  fireEvent.change(screen.getByPlaceholderText(/Buscar competencia/), { target: { value: 'cloth' } });
  expect(screen.getByText('Torneo Nacional')).toBeInTheDocument();
  expect(screen.queryByText('Copa suelta')).toBeNull();
});

it('un certamen con una sola categoría se ve como una competencia suelta', () => {
  const [item] = agruparCompetencias([{ id: 'u', nombre: 'Liga Uruguay', modalidad: 'Foam', categoria: 'Mixto', certamen: { _id: 'x', nombre: 'Liga' } }]);
  expect(item).toMatchObject({ enlace: '/competencias/u', nombre: 'Liga Uruguay', detalle: 'Foam · Mixto', esGrupo: false });
});

it('pasa de una categoría a otra en la misma edición y pestaña', () => {
  render(<MemoryRouter><CategoriasCertamen certamen={nacional} competenciaId="fm" temporadaId="t1" tab="partidos" /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Foam Masculino' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Cloth Mixto' })).toHaveAttribute('href', '/competencias/cm?tab=partidos&temporada=t2');
});

describe('una LoD con Foam y Cloth', () => {
  const lod: Certamen = {
    _id: 'l', nombre: 'LoD Moran', organizacion: { _id: 'mo', nombre: 'Moran' },
    categorias: [
      { _id: 'f', nombre: 'x', modalidad: 'Foam', categoria: 'Libre', estado: 'en_curso', rankedEnabled: true },
      { _id: 'c', nombre: 'y', modalidad: 'Cloth', categoria: 'Libre', estado: 'en_creacion', rankedEnabled: true },
    ],
    // Se llaman igual pero se jugaron con un año de diferencia.
    ediciones: [{ _id: 'e0', nombre: 'Temporada 0', fechaInicio: '2025-11-28T00:00:00.000Z', fechaFin: null, estado: 'en_curso', categorias: [cat('f', 'Foam', 'Libre', 't1'), cat('c', 'Cloth', 'Libre', 't2')] }],
  };

  it('muestra un ranking por modalidad, sin ediciones ni equipos', async () => {
    (CertamenService.getById as jest.Mock).mockResolvedValue(lod);
    const { container } = montar('/certamenes/l');
    expect(await screen.findByRole('link', { name: /Foam Libre.*En curso/ })).toHaveAttribute('href', '/competencias/f?tab=leaderboard');
    expect(screen.getByRole('link', { name: /Cloth Libre/ })).toHaveAttribute('href', '/competencias/c?tab=leaderboard');
    expect(screen.queryByLabelText('Edición')).toBeNull();
    expect(screen.queryByText('Equipos a confirmar')).toBeNull();
    expect((await axe(container)).violations).toEqual([]);
  });

  it('al pasar de Foam a Cloth conserva la temporada del ranking', () => {
    render(<MemoryRouter><CategoriasCertamen certamen={lod} competenciaId="f" temporadaId="2027-Q1" tab="leaderboard" /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Cloth Libre' })).toHaveAttribute('href', '/competencias/c?tab=leaderboard&temporada=2027-Q1');
  });

  it('si no todas son de LoD, sigue mostrando las ediciones', async () => {
    (CertamenService.getById as jest.Mock).mockResolvedValue({ ...lod, categorias: [lod.categorias[0], { ...lod.categorias[1], rankedEnabled: false }] });
    montar('/certamenes/l');
    expect(await screen.findByLabelText('Edición')).toBeInTheDocument();
  });
});
