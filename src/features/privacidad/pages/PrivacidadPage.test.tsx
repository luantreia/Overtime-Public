import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import AvisoMedicion from '../components/AvisoMedicion';
import PrivacidadPage from './PrivacidadPage';
import { leerDecision } from '../../../shared/observabilidad/consentimiento';

const w = window as unknown as { iniciarMedicion?: jest.Mock };
const ver = (ruta = '/en/x') => render(<MemoryRouter initialEntries={[ruta]}><AvisoMedicion /><PrivacidadPage /></MemoryRouter>);

beforeEach(() => { localStorage.clear(); w.iniciarMedicion = jest.fn(); });
afterEach(() => { delete w.iniciarMedicion; });

it('no mide hasta que se acepta, y después no vuelve a preguntar', () => {
  ver();
  expect(w.iniciarMedicion).not.toHaveBeenCalled();
  expect(screen.getByText(/Todavía no elegiste/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
  expect(w.iniciarMedicion).toHaveBeenCalledTimes(1);
  expect(leerDecision()).toBe('si');
  expect(screen.queryByRole('region', { name: 'Measurement cookies' })).not.toBeInTheDocument();
});

it('al rechazar no mide y borra las cookies de medición', () => {
  act(() => { document.cookie = '_ga=1; path=/'; });
  ver();
  fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
  expect(w.iniciarMedicion).not.toHaveBeenCalled();
  expect(leerDecision()).toBe('no');
  expect(document.cookie).not.toContain('_ga');
});

it('donde no se mide (localhost o un enlace con clave) no pregunta', () => {
  delete w.iniciarMedicion;
  ver();
  expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
});
