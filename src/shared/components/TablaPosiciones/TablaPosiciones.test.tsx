import React from 'react';
import { render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { axe, toHaveNoViolations } from 'jest-axe';
import { TablaPosiciones } from './TablaPosiciones';
import { resumenReglas } from './ReglasTorneo';
import { getTablaFase } from '../../../features/competencias/services/tablaFaseService';

jest.mock('../../../features/competencias/services/tablaFaseService', () => ({
  ...jest.requireActual('../../../features/competencias/services/tablaFaseService'),
  getTablaFase: jest.fn(),
}));
expect.extend(toHaveNoViolations);

const fila = (n: number, division: string, posicion: number, extra = {}) => ({
  _id: `p${n}`, equipo: { _id: `e${n}`, nombre: `Equipo ${n}`, escudo: null }, grupo: null, division, posicion,
  puntos: 9 - posicion, partidosJugados: 3, partidosGanados: 1, partidosEmpatados: 0, partidosPerdidos: 2, diferenciaPuntos: 0,
  clasificado: false, eliminado: false, ...extra,
});
const posiciones = [
  fila(1, 'A', 1), fila(2, 'A', 2, { zona: 'promocion' }), fila(3, 'A', 3, { zona: 'desciende' }), fila(4, 'A', 4, { seBajo: true }),
  fila(5, 'B', 1, { zona: 'asciende' }), fila(6, 'B', 2, { zona: 'promocion' }), fila(7, 'B', 3),
];
const mostrar = async (extra = {}, props = {}) => {
  (getTablaFase as jest.Mock).mockResolvedValue({ fase: { _id: 'f' }, calculada: true, posiciones, reglas: null, ...extra });
  const view = render(<TablaPosiciones faseId="f" {...props} />);
  await screen.findAllByRole('table');
  return view;
};
const reglas = { descienden: 1, ascienden: 1, promocion: 1, cambio: null };
const filaDe = (nombre: string) => screen.getByRole('row', { name: new RegExp(nombre) });

describe('ascensos en la tabla', () => {
  it.each(['clara', 'cancha'])('marca las zonas con símbolo y texto, explica sólo las que hay y dice quién se bajó (%s)', async (variante) => {
    const { container } = await mostrar({ reglas }, { variante });
    expect(screen.getByText(/Baja 1, sube 1 y hay 1 partido de promoción/)).toBeInTheDocument();
    expect(filaDe('Equipo 3')).toHaveTextContent('▼(desciende)');
    expect(filaDe('Equipo 5')).toHaveTextContent('▲(asciende)');
    expect(filaDe('Equipo 1')).not.toHaveTextContent(/[▲◆▼]/);
    expect(within(filaDe('Equipo 4')).getByText('Se bajó')).toBeInTheDocument();
    expect(screen.getAllByText('Juega la promoción')).toHaveLength(2);
    expect(screen.getAllByText('Desciende')).toHaveLength(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('sin reglas, o con el backend anterior, no agrega nada', async () => {
    await mostrar({ reglas: undefined, posiciones: [fila(1, 'A', 1), fila(5, 'B', 1)] });
    expect(screen.queryByText(/Entre divisiones/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Asciende|Desciende|promoción|Se bajó/)).not.toBeInTheDocument();
  });

  it('dice si las reglas cambiaron con el torneo empezado y qué decían antes', async () => {
    await mostrar({ reglas: { ...reglas, cambio: { en: '2026-05-03T15:00:00Z', antes: { descienden: 2, ascienden: 2, promocion: 0 } } } });
    expect(screen.getByText(/cambió las reglas el 3 de mayo, con el torneo empezado\. Antes: bajan 2, suben 2 y no hay promoción\./)).toBeInTheDocument();
  });

  it('si lo que cambió no son las cantidades, no repite lo mismo', async () => {
    await mostrar({ reglas: { ...reglas, cambio: { en: '2026-05-03T15:00:00Z', antes: { descienden: 1, ascienden: 1, promocion: 1 } } } });
    expect(screen.getByText(/cambió las reglas/)).not.toHaveTextContent('Antes');
  });

  it('resume cada combinación', () => {
    expect(resumenReglas({ descienden: 0, ascienden: 0, promocion: 0 })).toBe('Nadie cambia de división');
    expect(resumenReglas({ descienden: 0, ascienden: 2, promocion: 2 })).toBe('No baja nadie directo, suben 2 y hay 2 partidos de promoción');
  });
});
