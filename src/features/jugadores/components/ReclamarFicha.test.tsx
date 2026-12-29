import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ReclamarFicha from './ReclamarFicha';
import { JugadorService } from '../services/jugadorService';
import { reenviarVerificacion } from '../../auth/services/authService';

let mockUsuario: { id: string } | null = { id: 'yo' };
jest.mock('../../../app/providers/AuthContext', () => ({ useAuth: () => ({ user: mockUsuario }) }));
jest.mock('../../../shared/components/Toast/ToastProvider', () => ({ useToast: () => ({ addToast: jest.fn() }) }));
jest.mock('../services/jugadorService', () => ({ JugadorService: { claim: jest.fn(), getMiReclamo: jest.fn() } }));
jest.mock('../../auth/services/authService', () => ({ reenviarVerificacion: jest.fn() }));

const s = JugadorService as jest.Mocked<typeof JugadorService>;
const Donde = () => { const l = useLocation(); return <p>{l.pathname + l.search}</p>; };
const montar = (props = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<ReclamarFicha jugadorId="j1" {...props} />} />
          <Route path="*" element={<Donde />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
const pendiente = (extra = {}) => ({ ficha: null, pendiente: { jugadorId: 'j1', nombre: 'Ana', faltaConfirmarEmail: false, ...extra } });

beforeEach(() => {
  jest.resetAllMocks();
  mockUsuario = { id: 'yo' };
  s.getMiReclamo.mockResolvedValue({ ficha: null, pendiente: null });
});

test('sin sesión lleva a crear la cuenta y volver a esta ficha', () => {
  mockUsuario = null;
  montar();
  fireEvent.click(screen.getByRole('button', { name: /¿Sos vos\?/ }));
  expect(screen.getByText('/register?redirect=/jugadores/j1')).toBeInTheDocument();
});

test('una ficha libre queda suya en el momento, con acceso a su panel', async () => {
  s.claim.mockResolvedValue({ vinculado: true });
  montar();
  const boton = await screen.findByRole('button', { name: /Soy yo/ });
  s.getMiReclamo.mockResolvedValue({ ficha: { _id: 'j1', nombre: 'Ana' }, pendiente: null });
  fireEvent.click(boton);
  expect(await screen.findByText('Esta ficha es tuya')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Ir a mi panel' })).toHaveAttribute('href', expect.stringMatching(/\/dashboard$/));
});

test('si falta confirmar el email lo dice, deja reenviarlo y no ofrece reclamar de nuevo', async () => {
  (reenviarVerificacion as jest.Mock).mockResolvedValue({ message: 'ok' });
  s.getMiReclamo.mockResolvedValue(pendiente({ faltaConfirmarEmail: true }));
  montar();
  fireEvent.click(await screen.findByRole('button', { name: 'Reenviar el mail' }));
  await waitFor(() => expect(reenviarVerificacion).toHaveBeenCalled());
  expect(screen.queryByRole('button', { name: /Soy yo/ })).toBeNull();
});

test('con un pedido por otra ficha dice por cuál', async () => {
  s.getMiReclamo.mockResolvedValue(pendiente({ jugadorId: 'j2', nombre: 'Beto' }));
  montar();
  expect(await screen.findByText('Ya pediste la ficha de Beto')).toBeInTheDocument();
});

test('con dueño ofrece disputarla; si no se pudo saber el estado, igual deja reclamar', async () => {
  const { unmount } = montar({ duenio: 'otro', perfilReclamado: true });
  expect(screen.getByText('¿Es tuyo? Reclamalo')).toBeInTheDocument();
  unmount();
  s.getMiReclamo.mockRejectedValue(new Error('x'));
  montar();
  expect(await screen.findByRole('button', { name: /Soy yo/ })).toBeInTheDocument();
});
