import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import QuieroJugarPage from './QuieroJugarPage';
import { fetchWithAuth } from '../../../utils/apiClient';
import { SedeService } from '../../sedes/services/sedeService';

jest.mock('../../../utils/apiClient', () => ({ fetchWithAuth: jest.fn() }));
jest.mock('../../sedes/services/sedeService', () => ({ SedeService: { getById: jest.fn() } }));

const montar = (url = '/quiero-jugar') => {
  (SedeService.getById as jest.Mock).mockResolvedValue({ id: 's1', nombre: 'Moran' });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}><QuieroJugarPage /></MemoryRouter>
    </QueryClientProvider>,
  );
};
const completar = () => {
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Sofi' } });
  fireEvent.change(screen.getByLabelText('WhatsApp'), { target: { value: '11 2345 6789' } });
  fireEvent.change(screen.getByLabelText('Barrio o ciudad'), { target: { value: 'Palermo' } });
  fireEvent.change(screen.getByLabelText(/Cómo nos encontraste/), { target: { value: 'amigo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Quiero jugar' }));
};

it('manda el pedido sin sesión, con la sede desde la que se pidió', async () => {
  (fetchWithAuth as jest.Mock).mockResolvedValue({ ok: true });
  montar('/quiero-jugar?sede=s1');
  await screen.findByText(/sumarte en Moran/);
  completar();
  await screen.findByText('¡Recibimos tu pedido!');
  expect(fetchWithAuth).toHaveBeenCalledWith('/pedidos-jugar', {
    method: 'POST',
    useAuth: false,
    body: { nombre: 'Sofi', telefono: '11 2345 6789', zona: 'Palermo', experiencia: 'nunca', dias: '', origen: 'amigo', sitio: '', sede: 's1' },
  });
});

it('si falla, lo dice y no borra lo escrito', async () => {
  (fetchWithAuth as jest.Mock).mockRejectedValue(new TypeError('Failed to fetch'));
  montar();
  completar();
  expect((await screen.findByRole('alert')).textContent).toMatch(/Revisá tu conexión/);
  expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Sofi');
});

const ACTIVIDAD = {
  id: 'a1', nombre: 'Recreativo', dia: '2027-01-11', horaInicio: '19:00', horaFin: '21:00', inicio: '2027-01-11T22:00:00.000Z', fin: '2027-01-12T00:00:00.000Z',
  descripcion: '', organiza: 'Almirante Brown', sede: { _id: 's1', nombre: 'Pueyrredón', direccion: 'Calle 1' }, ubicacion: '',
};
const conActividad = (respuesta: () => unknown) =>
  (fetchWithAuth as jest.Mock).mockReset().mockImplementation(async (url: string) => (url.includes('/actividad/') ? respuesta() : { ok: true }));

it('con la actividad elegida pide menos, y al terminar se puede agendar e invitar', async () => {
  conActividad(() => ACTIVIDAD);
  montar('/quiero-jugar?actividad=a1&dia=2027-01-11&de=amigo');
  await screen.findByText(/lunes 11 de enero, 19:00 a 21:00/i);
  expect(screen.queryByLabelText('Barrio o ciudad')).toBeNull();
  expect(screen.queryByLabelText(/Cómo nos encontraste/)).toBeNull();
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ana' } });
  fireEvent.change(screen.getByLabelText('WhatsApp'), { target: { value: '11 2345 6789' } });
  fireEvent.click(screen.getByRole('button', { name: 'Quiero ir' }));
  const invitar = await screen.findByRole('link', { name: /Invitar a alguien/ });
  expect(fetchWithAuth).toHaveBeenLastCalledWith('/pedidos-jugar', expect.objectContaining({
    body: { nombre: 'Ana', telefono: '11 2345 6789', experiencia: 'nunca', sitio: '', origen: 'amigo', actividad: { id: 'a1', dia: '2027-01-11' } },
  }));
  expect(decodeURIComponent(invitar.getAttribute('href')!)).toMatch(/lunes 11 de enero a las 19:00.*en Pueyrredón.*\/quiero-jugar\?actividad=a1&dia=2027-01-11&de=amigo$/);
  expect(screen.getByRole('link', { name: /Google Calendar/ }).getAttribute('href')).toContain('20270111T220000Z%2F20270112T000000Z');
});

it('si la fecha ya pasó ofrece la próxima', async () => {
  conActividad(() => ACTIVIDAD);
  montar('/quiero-jugar?actividad=a1&dia=2027-01-04');
  await screen.findByText(/La próxima es/);
});

it('si la actividad no está disponible, deja pedir igual', async () => {
  conActividad(() => { throw new Error('404'); });
  montar('/quiero-jugar?actividad=vieja');
  await screen.findByText(/ya no está disponible/);
  expect(screen.getByLabelText('Barrio o ciudad')).toBeTruthy();
});
