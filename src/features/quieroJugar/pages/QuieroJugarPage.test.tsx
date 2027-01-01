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
