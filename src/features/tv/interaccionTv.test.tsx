import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import BotonMeGusta from './components/BotonMeGusta';
import { useContarReproduccion, useInteraccionTv } from './useInteraccionTv';
import { usePresenciaTv } from './usePresenciaTv';
import { tomarConexion } from './conexionTv';
import * as servicio from './interaccionTvService';
import { socket } from '../../shared/utils/socket';

let mockUsuario: { id: string } | null = { id: 'yo' };
const mockEscuchas: Record<string, (d?: unknown) => void> = {};
jest.mock('../../shared/utils/socket', () => {
  const s = {
    connected: false,
    on: (e: string, f: (d?: unknown) => void) => { mockEscuchas[e] = f; },
    off: () => undefined,
    emit: jest.fn(),
    connect: jest.fn(() => { s.connected = true; }),
    disconnect: jest.fn(() => { s.connected = false; }),
  };
  return { socket: s };
});
jest.mock('../../app/providers/AuthContext', () => ({ useAuth: () => ({ user: mockUsuario }) }));
jest.mock('../../shared/components/Toast/ToastProvider', () => ({ useToast: () => ({ addToast: () => undefined }) }));
jest.mock('./interaccionTvService', () => ({
  idNavegador: () => 'navegador-de-prueba', leerNumeros: jest.fn(), leerMeGusta: jest.fn(), sumarReproduccion: jest.fn(), marcarMeGusta: jest.fn(),
}));
const s = servicio as jest.Mocked<typeof servicio>;

let estado = 1;
const player = { current: { getPlayerState: () => estado } } as unknown as Parameters<typeof useContarReproduccion>[0];
const Pantalla = ({ id = 'v1' }: { id?: string | null }) => {
  const { numeros, meGustan, alternarMeGusta } = useInteraccionTv();
  useContarReproduccion(player, id);
  return (
    <>
      <p>vistas: {numeros.v1?.vistas ?? 0}</p>
      <BotonMeGusta gusta={meGustan.includes('v1')} cantidad={numeros.v1?.meGusta ?? 0} onCambiar={(g) => alternarMeGusta('v1', g)} />
    </>
  );
};
const montar = (hijo: React.ReactElement) => {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={cliente}><MemoryRouter>{hijo}</MemoryRouter></QueryClientProvider>);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUsuario = { id: 'yo' };
  estado = 1;
  // CRA resetea los mocks antes de cada prueba.
  (socket.connect as jest.Mock).mockImplementation(() => { socket.connected = true; });
  s.leerNumeros.mockResolvedValue({ v1: { vistas: 4, meGusta: 1 } });
  s.leerMeGusta.mockResolvedValue([]);
  window.YT = { PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 } } as unknown as typeof window.YT;
});
afterEach(() => jest.useRealTimers());

test('cuenta a los 30 segundos vistos, sin sumar la pausa, y una sola vez', async () => {
  s.sumarReproduccion.mockResolvedValue({ contada: true });
  jest.useFakeTimers();
  montar(<Pantalla />);
  await act(async () => { jest.advanceTimersByTime(20_000); });
  estado = 2;
  await act(async () => { jest.advanceTimersByTime(60_000); });
  expect(s.sumarReproduccion).not.toHaveBeenCalled();
  estado = 1;
  await act(async () => { jest.advanceTimersByTime(10_000); });
  await act(async () => { jest.advanceTimersByTime(90_000); });
  expect(s.sumarReproduccion).toHaveBeenCalledTimes(1);
  expect(s.sumarReproduccion).toHaveBeenCalledWith('v1');
  expect(screen.getByText('vistas: 5')).toBeTruthy();
});

test('marca y saca el me gusta', async () => {
  s.marcarMeGusta.mockResolvedValueOnce({ gusta: true, meGusta: 2 }).mockResolvedValueOnce({ gusta: false, meGusta: 1 });
  montar(<Pantalla id={null} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Me gusta, 1 en total' }));
  const boton = await screen.findByRole('button', { name: 'Me gusta, 2 en total' });
  await waitFor(() => expect(boton.getAttribute('aria-pressed')).toBe('true'));
  fireEvent.click(boton);
  await waitFor(() => expect(boton.getAttribute('aria-pressed')).toBe('false'));
  expect(s.marcarMeGusta.mock.calls).toEqual([['v1', true], ['v1', false]]);
});

test('sin cuenta no guarda nada', async () => {
  mockUsuario = null;
  montar(<Pantalla id={null} />);
  fireEvent.click(await screen.findByRole('button', { name: /Iniciá sesión/ }));
  expect(s.marcarMeGusta).not.toHaveBeenCalled();
  expect(s.leerMeGusta).not.toHaveBeenCalled();
});

test('presencia: avisa al cambiar de canal y no corta la conexión que usa el chat', () => {
  const Presencia = ({ salas }: { salas: string[] }) => <p>{usePresenciaTv(salas).tv ?? 'nadie'}</p>;
  const soltarChat = tomarConexion();
  const { rerender, unmount } = render(<Presencia salas={['tv']} />);
  act(() => mockEscuchas['tv:mirando']({ salas: { tv: 7 } }));
  expect(screen.getByText('7')).toBeTruthy();
  rerender(<Presencia salas={[]} />);
  const mirar = (socket.emit as jest.Mock).mock.calls.filter(([e]) => e === 'tv:mirar').map(([, d]) => d.salas);
  expect(mirar).toEqual([['tv'], []]);
  unmount();
  expect(socket.disconnect).not.toHaveBeenCalled();
  soltarChat();
  expect(socket.disconnect).toHaveBeenCalledTimes(1);
});
