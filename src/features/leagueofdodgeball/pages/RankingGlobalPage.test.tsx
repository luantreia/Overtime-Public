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
