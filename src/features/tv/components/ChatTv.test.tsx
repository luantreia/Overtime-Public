import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'jest-axe';
import ChatTv from './ChatTv';
import * as servicio from '../chatTvService';

const mockEscuchas: Record<string, (d: unknown) => void> = {};
let mockUsuario: { id: string; rol?: string } | null = { id: 'yo' };

jest.mock('../../../shared/utils/socket', () => ({
  socket: {
    connected: false,
    on: (e: string, f: (d: unknown) => void) => { mockEscuchas[e] = f; },
    off: () => undefined, emit: () => undefined, connect: () => undefined, disconnect: () => undefined,
  },
}));
jest.mock('../../../app/providers/AuthContext', () => ({ useAuth: () => ({ user: mockUsuario }) }));
jest.mock('../../../shared/components/Toast/ToastProvider', () => ({
  useToast: () => ({ addToast: () => undefined }),
  useConfirm: () => () => Promise.resolve(true),
}));
jest.mock('../chatTvService', () => ({
  LARGO_MAXIMO_CHAT: 300,
  leerChat: jest.fn(), escribirEnChat: jest.fn(), reportarMensaje: jest.fn(), borrarMensaje: jest.fn(), reenviarVerificacion: jest.fn(),
}));

const s = servicio as jest.Mocked<typeof servicio>;
const m = (id: string, texto: string, extra = {}): servicio.MensajeChatTv => ({
  _id: id, sala: 'tv', nombre: 'Ana', texto, estado: 'visible', createdAt: `2026-12-29T10:00:0${id}.000Z`, mio: false, yaReporte: false, ...extra,
});
const montar = async () => {
  const view = render(<MemoryRouter><ChatTv sala="tv" titulo="Chat de la TV" /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Abrir chat' }));
  await screen.findByText('hola');
  return view;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUsuario = { id: 'yo' };
  s.leerChat.mockResolvedValue([m('1', 'hola')]);
});

test('recibe, marca y borra mensajes en tiempo real, sin duplicar', async () => {
  const { container } = await montar();
  act(() => mockEscuchas['chat:mensaje']({ sala: 'tv', mensaje: m('2', 'nuevo') }));
  act(() => mockEscuchas['chat:mensaje']({ sala: 'tv', mensaje: m('2', 'nuevo') }));
  act(() => mockEscuchas['chat:mensaje']({ sala: 'vivo:x', mensaje: m('3', 'de otra sala') }));
  expect(screen.getAllByText('nuevo')).toHaveLength(1);
  expect(screen.queryByText('de otra sala')).toBeNull();
  act(() => mockEscuchas['chat:reportado']({ sala: 'tv', _id: '2' }));
  expect(screen.getByText('Reportado por la comunidad')).toBeTruthy();
  expect((await axe(container)).violations).toEqual([]);
  act(() => mockEscuchas['chat:borrado']({ sala: 'tv', _id: '2' }));
  expect(screen.queryByText('nuevo')).toBeNull();
});

test('reportar por tercera vez saca el mensaje', async () => {
  s.reportarMensaje.mockResolvedValue({ estado: 'borrado' });
  await montar();
  fireEvent.click(screen.getByRole('button', { name: 'Reportar mensaje de Ana' }));
  await waitFor(() => expect(screen.queryByText('hola')).toBeNull());
});

test('reportar sin email confirmado ofrece reenviar el mail y deja el mensaje', async () => {
  s.reportarMensaje.mockRejectedValue(Object.assign(new Error('x'), { details: { codigo: 'email_sin_verificar' } }));
  await montar();
  fireEvent.click(screen.getByRole('button', { name: 'Reportar mensaje de Ana' }));
  expect(await screen.findByText('Reenviar el mail')).toBeTruthy();
  expect(screen.getByText('hola')).toBeTruthy();
});

test('el Super Admin borra mensajes ajenos; el resto no ve ese botón', async () => {
  const { unmount } = await montar();
  expect(screen.queryByRole('button', { name: 'Borrar mensaje de Ana' })).toBeNull();
  unmount();
  mockUsuario = { id: 'jefe', rol: 'admin' };
  s.borrarMensaje.mockResolvedValue(undefined);
  await montar();
  fireEvent.click(screen.getByRole('button', { name: 'Borrar mensaje de Ana' }));
  await waitFor(() => expect(screen.queryByText('hola')).toBeNull());
  expect(s.borrarMensaje).toHaveBeenCalledWith('1');
});

test('al cambiar de canal muestra sólo los mensajes de ese canal', async () => {
  const { rerender } = await montar();
  s.leerChat.mockResolvedValue([m('2', 'charla de foam', { sala: 'canal:x' })]);
  rerender(<MemoryRouter><ChatTv sala="canal:x" titulo="Chat de Foam" /></MemoryRouter>);
  expect(await screen.findByText('charla de foam')).toBeTruthy();
  expect(screen.queryByText('hola')).toBeNull();
  expect(s.leerChat).toHaveBeenLastCalledWith('canal:x');
});

test('los comentarios de un partido se piden recién al destaparlos, y se tapan al cambiar de partido', async () => {
  const ver = (sala: string) => <MemoryRouter><ChatTv sala={sala} titulo="Comentarios del partido" taparPorSpoilers /></MemoryRouter>;
  const { rerender } = render(ver('video:a'));
  fireEvent.click(screen.getByRole('button', { name: 'Abrir chat' }));
  expect(s.leerChat).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Ver comentarios' }));
  expect(await screen.findByText('hola')).toBeTruthy();
  rerender(ver('video:b'));
  expect(screen.getByRole('button', { name: 'Ver comentarios' })).toBeTruthy();
  expect(screen.queryByText('hola')).toBeNull();
});

test('sin cuenta se lee pero no se escribe ni se reporta', async () => {
  mockUsuario = null;
  await montar();
  expect(screen.getByText('Iniciá sesión para escribir')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Reportar/ })).toBeNull();
});
