import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { axe } from 'jest-axe';
import DetallePartido from './DetallePartido';
import { PartidoService } from '../../../features/partidos/services/partidoService';

jest.mock('../SedeMap/SedeMap', () => () => null);
jest.mock('../SharePartidoModal/SharePartidoModal', () => ({ SharePartidoModal: () => null }));
jest.mock('../../../features/competencias/components/PlayerRankedHistoryModal', () => ({ PlayerRankedHistoryModal: () => null }));

const montar = async (extra: object, { sets = [] as object[], jugadores = [] as object[], url = '/partidos/p1' } = {}) => {
  jest.spyOn(PartidoService, 'getById').mockResolvedValue({
    _id: 'p1', estado: 'finalizado', marcadorLocal: 2, marcadorVisitante: 1, modalidad: 'Foam',
    equipoLocal: { _id: 'l', nombre: 'Berserk' }, equipoVisitante: { _id: 'v', nombre: 'Moran' }, ...extra,
  } as never);
  jest.spyOn(PartidoService, 'getSets').mockResolvedValue(sets);
  jest.spyOn(PartidoService, 'getJugadorPartido').mockResolvedValue(jugadores);
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(<QueryClientProvider client={cliente}><MemoryRouter initialEntries={[url]}><DetallePartido partidoId="p1" /></MemoryRouter></QueryClientProvider>);
  await screen.findByRole('heading', { level: 1, name: 'Berserk vs Moran' });
  return view;
};
const pestanas = () => screen.queryAllByRole('tab').map((t) => t.textContent);

test('abre en el video y al cambiar de pestaña no lo desmonta', async () => {
  const { container } = await montar(
    { videoUrl: 'https://youtu.be/M7lc1UVf-VE' },
    {
      sets: [{ numeroSet: 1, ganadorSet: 'local' }, { numeroSet: 2, ganadorSet: 'visitante' }],
      jugadores: [{ jugador: { _id: 'j1', nombre: 'Ana' }, equipo: 'l', puntos: 3 }],
    },
  );
  expect(pestanas()).toEqual(['Video', 'Sets', 'Jugadores', 'Info']);
  const video = screen.getByTitle('Video del partido');
  fireEvent.click(screen.getByRole('tab', { name: 'Sets' }));
  expect(screen.getByTitle('Video del partido')).toBe(video);
  expect(screen.getByRole('heading', { name: 'Set 2' })).toBeTruthy(); // arranca en el último
  fireEvent.click(screen.getByRole('button', { name: 'Set 1, Ganó Berserk, van 1-0' }));
  expect(screen.getByRole('heading', { name: 'Set 1' })).toBeTruthy();
  expect((await axe(container, { rules: { 'frame-tested': { enabled: false } }, iframes: false } as never)).violations).toEqual([]);
  fireEvent.click(screen.getByRole('tab', { name: 'Jugadores' }));
  expect(screen.getByText('3 pts')).toBeTruthy();
  expect(screen.getByText('Sin jugadores cargados')).toBeTruthy();
});

test('sin video, sets ni jugadores muestra la información sin pestañas, aunque la URL pida otra', async () => {
  await montar({ videoUrl: 'no es un link' }, { url: '/partidos/p1?tab=video' });
  expect(pestanas()).toEqual([]);
  expect(screen.getByText('Competencia')).toBeTruthy();
});

test('ranked: muestra el ELO de cada jugador y se puede tocar', async () => {
  jest.spyOn(PartidoService, 'getMatchPlayers').mockResolvedValue([
    { playerId: { _id: 'a', nombre: 'Ana' }, teamColor: 'rojo', delta: 12.3456 },
    { playerId: { _id: 'b', nombre: 'Beto' }, teamColor: 'azul', delta: -4.2 },
  ]);
  await montar({ esRanked: true }, { url: '/partidos/p1?tab=jugadores' });
  expect(screen.getByRole('button', { name: /Ana.*\+12\.346 ELO/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Beto.*-4\.200 ELO/ })).toBeTruthy();
});
