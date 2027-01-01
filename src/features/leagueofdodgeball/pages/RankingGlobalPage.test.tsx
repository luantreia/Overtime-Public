import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import RankingGlobalPage from './RankingGlobalPage';
import { RankedService } from '../../competencias/services/rankedService';
import { CompetenciaService } from '../../competencias/services/competenciaService';

const abrir = (url: string) => {
  const pedido = jest.spyOn(RankedService, 'getLeaderboard').mockResolvedValue({ ok: true, items: [] } as any);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[url]}>
        <RankingGlobalPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return pedido;
};
const ultimaTemporada = (pedido: jest.SpyInstance) => pedido.mock.calls[pedido.mock.calls.length - 1]?.[0].season;

describe('temporada con la que abre el ranking', () => {
  beforeEach(() => {
    // 1/1 00:30 UTC todavía es 31/12 en Argentina: sigue siendo Q4.
    jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2027, 0, 1, 0, 30));
    jest.spyOn(CompetenciaService, 'getAll').mockResolvedValue([] as any);
    jest.spyOn(RankedService, 'getTemporadas').mockResolvedValue([]);
  });
  afterEach(() => jest.restoreAllMocks());

  it('sin temporada en la URL abre la que está en curso, y se puede pasar al histórico', async () => {
    const pedido = abrir('/ranking');
    await waitFor(() => expect(ultimaTemporada(pedido)).toBe('2026-Q4'));
    const selector = screen.getByRole('combobox') as HTMLSelectElement;
    expect(selector.value).toBe('2026-Q4');
    fireEvent.change(selector, { target: { value: '' } });
    await waitFor(() => expect(ultimaTemporada(pedido)).toBeUndefined());
    expect(selector.value).toBe('');
  });

  it('si la que empezó no tiene tabla, abre la última que sí y lo avisa', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2027, 0, 2));
    const temporadas = jest.spyOn(RankedService, 'getTemporadas').mockResolvedValue([
      { _id: '2026-Q3', nombre: 'Q3 2026', conDatos: true }, { _id: '2026-Q4', nombre: 'Q4 2026', conDatos: true }, { _id: '2027-Q1', nombre: 'Q1 2027', conDatos: false },
    ]);
    const pedido = abrir('/ranking?modalidad=Cloth');
    expect((await screen.findByRole('status')).textContent).toBe('Empezó Q1 2027 y todavía no hay partidos. Ésta es la última tabla, Q4 2026.');
    expect(temporadas).toHaveBeenCalledWith(undefined, { modalidad: 'Cloth', categoria: 'Libre' });
    expect(pedido.mock.calls.map(([p]) => p.season)).toEqual(['2026-Q4']);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '2027-Q1' } });
    await waitFor(() => expect(ultimaTemporada(pedido)).toBe('2027-Q1'));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('respeta la temporada de la URL', async () => {
    const pedido = abrir('/ranking?temporada=2026-Q2');
    await waitFor(() => expect(ultimaTemporada(pedido)).toBe('2026-Q2'));
  });

  it('cada temporada dice si está en curso o finalizada', async () => {
    jest.spyOn(RankedService, 'getTemporadas').mockResolvedValue([
      { _id: '2026-Q3', nombre: 'Temporada 3 · Q3 2026' }, { _id: '2026-Q4', nombre: 'Temporada 4 · Q4 2026' },
    ]);
    abrir('/ranking');
    expect(await screen.findByRole('option', { name: 'Temporada 3 · Q3 2026 (finalizada)' })).toBeTruthy();
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Histórico', 'Temporada 4 · Q4 2026 (en curso)', 'Temporada 3 · Q3 2026 (finalizada)',
    ]);
  });
});

describe('LoD con varias categorías', () => {
  const moran = { _id: 'moran', nombre: 'LoD Moran' };
  const lod = (id: string, nombre: string, modalidad: string, categoria: string, certamen: any = null) =>
    ({ id, nombre, modalidad, categoria, certamen, estado: 'en_curso', rankedEnabled: true });
  // jsdom no lo trae y la cinta de chips lo usa.
  beforeAll(() => { (window as any).ResizeObserver = class { observe() {} disconnect() {} }; });
  const ultimo = (pedido: jest.SpyInstance) => pedido.mock.calls[pedido.mock.calls.length - 1]?.[0];

  beforeEach(() => {
    jest.spyOn(CompetenciaService, 'getAll').mockResolvedValue([
      lod('mf', 'LOD FOAM MORAN', 'Foam', 'Libre', moran),
      lod('vp', 'LoD VP', 'Foam', 'Libre'),
      lod('mc', 'LOD CLOTH MORAN', 'Cloth', 'Libre', moran),
      lod('mcm', 'LOD CLOTH MORAN MIXTO', 'Cloth', 'Mixto', moran),
    ] as any);
    jest.spyOn(RankedService, 'getTemporadas').mockResolvedValue([]);
  });
  afterEach(() => jest.restoreAllMocks());

  it('va en un solo chip, abre la modalidad que se miraba y se cambia con los botones', async () => {
    const pedido = abrir('/ranking?modalidad=Cloth&temporada=2026-Q4');
    fireEvent.click(await screen.findByRole('button', { name: /LoD Moran/ }));
    expect(screen.queryByText('LOD FOAM MORAN')).toBeNull();
    await waitFor(() => expect(ultimo(pedido)).toMatchObject({ competition: 'mc', modalidad: 'Cloth', categoria: 'Libre', season: '2026-Q4' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mixto' }));
    await waitFor(() => expect(ultimo(pedido)).toMatchObject({ competition: 'mcm', categoria: 'Mixto' }));
    // Foam no tiene Mixto: cae en la que hay y no ofrece otras.
    fireEvent.click(screen.getByRole('button', { name: 'Foam' }));
    await waitFor(() => expect(ultimo(pedido)).toMatchObject({ competition: 'mf', modalidad: 'Foam', categoria: 'Libre', season: '2026-Q4' }));
    expect(screen.queryByRole('group', { name: 'Categoría' })).toBeNull();
  });

  it('un enlace viejo a una categoría marca su LoD, y una suelta no ofrece botones', async () => {
    abrir('/ranking?competencia=mc');
    expect((await screen.findByRole('button', { name: /LoD Moran/ })).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Cloth' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /LoD VP/ }));
    expect(await screen.findByText('Foam · Libre')).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Modalidad' })).toBeNull();
  });
});
