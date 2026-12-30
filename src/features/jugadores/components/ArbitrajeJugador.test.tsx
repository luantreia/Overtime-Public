import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { axe } from 'jest-axe';
import ArbitrajeJugador from './ArbitrajeJugador';

const Donde = () => <p>{useLocation().pathname}</p>;
const partidos = Array.from({ length: 21 }, (_, i) => ({
  partido: { id: `p${i}`, estado: 'finalizado' as const, marcadorLocal: 2, marcadorVisitante: 1, equipoLocal: { id: 'l', nombre: `Local ${i}` }, equipoVisitante: { id: 'v', nombre: 'Moran' } },
  puestos: i ? ['Árbitro principal'] : ['Juez de línea', 'Planillero'],
}));

test('muestra el total por puesto, el puesto en cada partido y lleva al partido', async () => {
  const { container } = render(
    <MemoryRouter>
      <ArbitrajeJugador arbitraje={{ dirigidos: 21, puestos: [{ rol: 'arbitro', puesto: 'Árbitro principal', cantidad: 20 }, { rol: 'planillero', puesto: 'Planillero', cantidad: 1 }], partidos }} />
      <Donde />
    </MemoryRouter>,
  );
  expect(screen.getByText('20')).toBeTruthy();
  expect(screen.getByText('Juez de línea · Planillero')).toBeTruthy();
  expect((await axe(container)).violations).toEqual([]);
  expect(screen.queryByText('Local 20')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Ver más partidos' }));
  expect(screen.queryByRole('button', { name: 'Ver más partidos' })).toBeNull();
  fireEvent.click(screen.getByText('Local 20'));
  expect(screen.getByText('/partidos/p20')).toBeTruthy();
});
