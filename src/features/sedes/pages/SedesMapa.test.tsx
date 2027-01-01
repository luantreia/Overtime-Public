import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import SedesMapa from './SedesMapa';
import { SedeService } from '../services/sedeService';
import { PartidoService } from '../../partidos/services/partidoService';

jest.mock('react-leaflet', () => ({ MapContainer: () => null, TileLayer: () => null, Marker: () => null, Popup: () => null }));
jest.mock('../services/sedeService', () => ({ SedeService: { getAll: jest.fn(), getActividad: jest.fn() } }));
jest.mock('../../partidos/services/partidoService', () => ({ PartidoService: { getAll: jest.fn() } }));

const montar = async (actividad: () => Promise<unknown>) => {
  (SedeService.getAll as jest.Mock).mockResolvedValue([
    { id: 'a', nombre: 'Abandonada' }, { id: 'c', nombre: 'Cerrada' }, { id: 'm', nombre: 'Moran' },
  ]);
  (SedeService.getActividad as jest.Mock).mockImplementation(actividad);
  (PartidoService.getAll as jest.Mock).mockResolvedValue([]);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><SedesMapa /></MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByText('Moran');
};
const nombres = () => within(screen.getByRole('list')).getAllByRole('link').map((l) => l.textContent);

it('muestra primero las abiertas con horario, después las cerradas sin horario, y el resto a pedido', async () => {
  await montar(async () => [
    { sede: 'c', abiertas: [], cerrada: true },
    { sede: 'm', cerrada: false, abiertas: [{ _id: 'r', nombre: 'LoD', tipo: 'lod', diaSemana: 'viernes', horaInicio: '23:00', horaFin: '00:30', abiertoA: 'cualquiera' }] },
  ]);
  expect(nombres()).toHaveLength(2);
  expect(nombres()[0]).toMatch(/Moran.*Viernes 23:00 a 00:30/);
  expect(nombres()[1]).toMatch(/Cerrada.*Actividad de equipo, cerrada/);
  expect(nombres()[1]).not.toMatch(/\d\d:\d\d/);
  fireEvent.click(screen.getByRole('button', { name: /Ver otras 1/ }));
  expect(nombres()).toHaveLength(3);
});

it('si no se pudo saber la actividad, muestra todas', async () => {
  await montar(async () => { throw new Error('caído'); });
  expect(nombres()).toHaveLength(3);
});
