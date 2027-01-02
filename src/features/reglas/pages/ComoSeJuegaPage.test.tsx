import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ComoSeJuegaPage from './ComoSeJuegaPage';

// jsdom no tiene WebGL: se reemplaza la escena y se dispara a mano el fin de cada jugada.
let mockEscena: { mode: string; formato: string; corriendo: boolean; decision: string | null; onPregunta: () => void; onFin: () => void };
jest.mock('../components/court3d/Court3DScene', () => ({
  Court3DScene: (props: typeof mockEscena) => {
    mockEscena = props;
    return null;
  },
}));

const abrir = () => render(<MemoryRouter><ComoSeJuegaPage /></MemoryRouter>);

describe('Cómo se juega', () => {
  it('pasa sola de jugada y al final ofrece jugar', () => {
    abrir();
    expect(mockEscena.mode).toBe('posiciones');
    act(() => mockEscena.onFin());
    expect(mockEscena.mode).toBe('apertura');
    fireEvent.click(screen.getByRole('button', { name: 'Cómo se gana' }));
    expect(screen.queryByRole('link', { name: 'Quiero jugar' })).toBeNull();
    act(() => mockEscena.onFin());
    expect(screen.getByRole('link', { name: 'Quiero jugar' }).getAttribute('href')).toBe('/quiero-jugar');
    fireEvent.click(screen.getByText('Ver de nuevo desde el principio'));
    expect(mockEscena.mode).toBe('posiciones');
    expect(mockEscena.corriendo).toBe(true);
  });

  it('en la atajada espera la respuesta y, si no fue atajar, después muestra la atajada', () => {
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'La atajada' }));
    expect(mockEscena).toMatchObject({ mode: 'catch', decision: null, corriendo: true });
    act(() => mockEscena.onPregunta());
    expect(mockEscena.corriendo).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Esquivarla' }));
    expect(mockEscena).toMatchObject({ decision: 'esquivar', corriendo: true });
    expect(screen.queryByRole('button', { name: 'Esquivarla' })).toBeNull();
    act(() => mockEscena.onFin());
    expect(mockEscena).toMatchObject({ mode: 'catch', decision: 'atajar' });
    act(() => mockEscena.onFin());
    expect(mockEscena).toMatchObject({ mode: 'bloqueo', decision: null });
  });

  it('si nadie elige sigue sola con la atajada, salvo que esté en pausa', () => {
    jest.useFakeTimers();
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'La atajada' }));
    act(() => mockEscena.onPregunta());
    fireEvent.click(screen.getByRole('button', { name: 'Pausar la animación' }));
    act(() => { jest.advanceTimersByTime(20000); });
    expect(mockEscena.decision).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reproducir la animación' }));
    act(() => { jest.advanceTimersByTime(8000); });
    expect(mockEscena).toMatchObject({ decision: 'atajar', corriendo: true });
    jest.useRealTimers();
  });

  it('mide cada jugada una sola vez, el final y el clic en Quiero jugar', () => {
    const gtag = jest.fn();
    (window as unknown as { gtag?: unknown }).gtag = gtag;
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Cómo se gana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Las posiciones' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cómo se gana' }));
    act(() => mockEscena.onFin());
    fireEvent.click(screen.getByRole('link', { name: 'Quiero jugar' }));
    expect(gtag.mock.calls.map((c) => [c[1], c[2].jugada])).toEqual([
      ['reglas_jugada', '1_posiciones'],
      ['reglas_jugada', '8_gana'],
      ['reglas_completado', undefined],
      ['reglas_clic_jugar', undefined],
    ]);
    delete (window as unknown as { gtag?: unknown }).gtag;
  });

  it('cambia de modalidad sin perder la jugada y pausa mientras hay un panel abierto', () => {
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'El bloqueo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cloth' }));
    expect(mockEscena).toMatchObject({ mode: 'bloqueo', formato: 'cloth', corriendo: true });
    const boton = screen.getByRole('button', { name: 'Ayuda' });
    fireEvent.click(boton);
    expect(mockEscena.corriendo).toBe(false);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(mockEscena.corriendo).toBe(true);
    // eslint-disable-next-line testing-library/no-node-access -- el repo no carga jest-dom
    expect(document.activeElement).toBe(boton);
  });
});
