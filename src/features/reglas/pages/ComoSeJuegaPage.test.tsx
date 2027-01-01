import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ComoSeJuegaPage from './ComoSeJuegaPage';

// jsdom no tiene WebGL: se reemplaza la escena y se dispara a mano el fin de cada jugada.
let mockEscena: { mode: string; formato: string; corriendo: boolean; onFin: () => void };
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
    expect(screen.queryByText('Buscar un partido en La Plaza')).toBeNull();
    act(() => mockEscena.onFin());
    expect(screen.getByText('Buscar un partido en La Plaza')).toBeTruthy();
    fireEvent.click(screen.getByText('Ver de nuevo desde el principio'));
    expect(mockEscena.mode).toBe('posiciones');
    expect(mockEscena.corriendo).toBe(true);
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
