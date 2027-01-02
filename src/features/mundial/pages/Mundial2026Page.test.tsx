import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import Mundial2026Page from './Mundial2026Page';
import ReglasPage from '../../reglas/pages/ReglasPage';
import { categorias, historia, podio } from '../datos';

const ver = (pagina: React.ReactElement) => render(<MemoryRouter>{pagina}</MemoryRouter>);

describe('Mundial 2026', () => {
  it('el campeón cargado es el que ganó la final, en las seis categorías', () => {
    expect(categorias).toHaveLength(6);
    categorias.forEach((c) => {
      const final = c.llave.find((p) => p.etapa === 'final')!;
      expect(c.campeon).toBe(final.ml > final.mv ? final.local : final.visitante);
      expect(new Set(podio(c)).size).toBe(3);
    });
    expect(historia()[0].campeones).toEqual(categorias.map((c) => c.campeon));
  });

  it('se muestra en español y en inglés, y devuelve el idioma del documento al salir', () => {
    document.documentElement.lang = 'es';
    const { unmount } = ver(<Mundial2026Page idioma="en" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Dodgeball World Championship 2026');
    expect(screen.getAllByText('England').length).toBeGreaterThan(0);
    expect(document.documentElement.lang).toBe('en');
    unmount();
    expect(document.documentElement.lang).toBe('es');
    ver(<Mundial2026Page />);
    expect(screen.getAllByText('Inglaterra').length).toBeGreaterThan(0);
  });
});

it('la página de reglas muestra las preguntas y publica los mismos datos para buscadores', () => {
  ver(<ReglasPage />);
  expect(screen.getByRole('heading', { name: '¿Cuántos jugadores tiene un equipo de dodgeball?' })).toBeInTheDocument();
  // eslint-disable-next-line testing-library/no-node-access -- está en el head, fuera de lo que consulta Testing Library
  expect(document.getElementById('page-jsonld')?.textContent).toContain('FAQPage');
});
