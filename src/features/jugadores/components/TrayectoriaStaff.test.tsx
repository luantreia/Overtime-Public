import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'jest-axe';
import TrayectoriaStaff from './TrayectoriaStaff';

test('muestra cargo, equipo, período y el balance del equipo', async () => {
  const base = { equipo: { _id: 'e1', nombre: 'Osos' }, rol: 'entrenador', cargo: 'Director técnico', partidos: 0, ganados: 0, empatados: 0, perdidos: 0 };
  const { container } = render(
    <MemoryRouter>
      <TrayectoriaStaff etapas={[
        { ...base, desde: '2026-03-01T00:00:00.000Z', hasta: null, partidos: 4, ganados: 2, empatados: 1, perdidos: 1 },
        { ...base, rol: 'video_analista', cargo: 'Videoanalista', desde: '2024-03-01T00:00:00.000Z', hasta: '2025-01-10T00:00:00.000Z' },
      ]} />
    </MemoryRouter>,
  );
  const [actual, anterior] = screen.getAllByRole('listitem').map((l) => l.textContent);
  expect(actual).toMatch(/Director técnicoOsos · desde mar.* 20264 partidos del equipo: 2 ganados, 1 empatado, 1 perdido$/);
  expect(anterior).toMatch(/VideoanalistaOsos · mar.* 2024 a ene.* 2025$/);
  expect((await axe(container)).violations).toEqual([]);
});
