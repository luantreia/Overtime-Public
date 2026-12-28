import { pinDeSede } from './pinSede';

const nodo = (s: Parameters<typeof pinDeSede>[0]) => pinDeSede(s)?.options.html as HTMLElement | undefined;

it('usa el escudo del equipo o el logo de la organización', () => {
  expect(nodo({ equipo: { nombre: 'Moran', escudo: 'https://x/e.png' } })?.querySelector('img')?.src).toBe('https://x/e.png');
  expect(nodo({ organizacion: { nombre: 'Liga', logo: 'https://x/l.png' } })?.querySelector('img')?.src).toBe('https://x/l.png');
});

it('sin escudo, o si la imagen no abre, muestra las iniciales', () => {
  expect(nodo({ organizacion: { nombre: 'Club Social y Deportivo Moran', logo: '' } })?.textContent).toBe('MOR');
  const n = nodo({ equipo: { nombre: 'Moran', escudo: 'https://x/roto.png' } })!;
  n.querySelector('img')!.dispatchEvent(new Event('error'));
  expect(n.querySelector('img')).toBeNull();
  expect(n.textContent).toBe('MOR');
});

it('sin dueño queda el pin común', () => {
  expect(pinDeSede({ organizacion: null })).toBeUndefined();
});

it('un nombre con HTML no se interpreta', () => {
  const n = nodo({ equipo: { nombre: '<img src=x onerror=alert(1)>' } })!;
  expect(n.querySelector('img')).toBeNull();
});
