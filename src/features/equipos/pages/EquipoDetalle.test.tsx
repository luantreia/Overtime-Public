import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import EquipoDetalle from './EquipoDetalle';
import { EquipoService } from '../services/equipoService';
import { AfiliacionService } from '../../competencias/services/afiliacionService';
import { PartidoService } from '../../partidos/services/partidoService';

jest.mock('react-leaflet', () => ({ MapContainer: () => null, TileLayer: () => null, Marker: () => null, Popup: () => null }));
jest.mock('../services/equipoService', () => ({ EquipoService: { getById: jest.fn(), getCategorias: jest.fn() } }));
jest.mock('../../competencias/services/afiliacionService', () => ({ AfiliacionService: { deEquipo: jest.fn() } }));
jest.mock('../../partidos/services/partidoService', () => ({ PartidoService: { getAll: jest.fn() } }));
jest.mock('../../../app/providers/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
jest.mock('../../../shared/components/Toast/ToastProvider', () => ({ useToast: () => ({ addToast: jest.fn() }) }));

const partido = (id: string, estado: string, rival: string, fecha: string) => ({
  _id: id, estado, fecha, equipoLocal: { id: 'eq', nombre: 'Halcones' }, equipoVisitante: { nombre: rival },
});

const montar = (ruta = '/equipos/eq', partidos: unknown[] = [], equipo = {}) => {
  (EquipoService.getById as jest.Mock).mockResolvedValue({
    _id: 'eq', nombre: 'Halcones', pais: 'ARG', redesSociales: { instagram: 'instagram.com/halcones' }, jugadoresEquipos: [], ...equipo,
  });
  (AfiliacionService.deEquipo as jest.Mock).mockResolvedValue([{ _id: 'org', nombre: 'Asociación BA', imagen: null }]);
  (EquipoService.getCategorias as jest.Mock).mockResolvedValue([]);
  (PartidoService.getAll as jest.Mock).mockResolvedValue(partidos);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes><Route path="/equipos/:id" element={<EquipoDetalle />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

it('las redes quedan a la vista y el pedido de administración en Info, que devuelve el foco', async () => {
  montar();
  expect((await screen.findByRole('link', { name: 'Instagram' })).getAttribute('href')).toBe('https://instagram.com/halcones');
  expect(screen.queryByText('¿Sos responsable de este equipo?')).toBeNull();
  const info = screen.getByRole('button', { name: 'Info' });
  fireEvent.click(info);
  expect(screen.getByText('¿Sos responsable de este equipo?')).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(info).toHaveFocus());
});

it('dice a qué organización está afiliado', async () => {
  montar();
  expect((await screen.findByRole('link', { name: 'Asociación BA' })).getAttribute('href')).toBe('/organizaciones/org');
});

it('avisa si el equipo está disuelto', async () => {
  montar('/equipos/eq', [], { fechaDisolucion: '2024-01-01' });
  expect(await screen.findByText(/Disuelto/)).toBeTruthy();
});

it('una pestaña desconocida en la URL abre el plantel', async () => {
  montar('/equipos/eq?tab=cualquiera');
  expect((await screen.findByRole('tab', { name: 'Plantel' })).getAttribute('aria-selected')).toBe('true');
});

it('el calendario pone primero lo que falta jugar y al final lo vencido sin resultado', async () => {
  montar('/equipos/eq?tab=calendario', [
    partido('v', 'programado', 'Vencido', '2020-01-01T20:00:00.000Z'),
    partido('l', 'programado', 'Lejano', '2090-05-01T20:00:00.000Z'),
    partido('c', 'programado', 'Cercano', '2090-01-01T20:00:00.000Z'),
  ]);
  await screen.findByText('Cercano');
  expect(screen.getAllByText(/^(Vencido|Lejano|Cercano)$/).map((e) => e.textContent)).toEqual(['Cercano', 'Lejano', 'Vencido']);
});

it('sin próximos abre en los resultados', async () => {
  montar('/equipos/eq?tab=calendario', [partido('r', 'finalizado', 'Rival', '2025-01-01T20:00:00.000Z')]);
  expect((await screen.findByRole('tab', { name: 'Resultados (1)' })).getAttribute('aria-selected')).toBe('true');
});
