import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import PartidoCard from '../components/PartidoCard/PartidoCard';
import { motivoPorBaja } from './partidoBaja';

const partido = (estado: string, efecto?: string, equipo = 'e1') => ({
  estado, equipoLocal: { _id: 'e1', nombre: 'Hydra' }, equipoVisitante: { _id: 'e2', nombre: 'Linces' },
  baja: efecto ? { equipo, efecto } : null,
}) as any;

describe('partidos de un equipo que se bajó', () => {
  it('dice por qué no se jugó o no cuenta, sea local o visitante', () => {
    expect(motivoPorBaja(partido('cancelado', 'perdido'))).toEqual({ etiqueta: 'No se jugó', detalle: 'Se bajó Hydra: los puntos son para Linces.' });
    expect(motivoPorBaja(partido('cancelado', 'perdido', 'e2'))?.detalle).toBe('Se bajó Linces: los puntos son para Hydra.');
    expect(motivoPorBaja(partido('finalizado', 'anulado'))?.etiqueta).toBe('No cuenta');
    expect(motivoPorBaja(partido('cancelado', 'anulado'))?.detalle).toBe('Se bajó Hydra: no cuenta para la tabla.');
  });

  it('no dice nada sin baja, o si la organización lo reprogramó', () => {
    expect(motivoPorBaja(partido('cancelado'))).toBeNull();
    expect(motivoPorBaja(partido('programado', 'perdido'))).toBeNull();
  });

  it('la tarjeta lo muestra en vez de "Cancelado"', () => {
    render(<PartidoCard partido={partido('cancelado', 'perdido')} />);
    expect(screen.getByText('No se jugó')).toBeInTheDocument();
    expect(screen.getByText(/los puntos son para Linces/)).toBeInTheDocument();
    expect(screen.queryByText('Cancelado')).not.toBeInTheDocument();
  });
});
