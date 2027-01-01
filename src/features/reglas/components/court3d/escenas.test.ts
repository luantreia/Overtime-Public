import { escenasExplicadas } from '../../data/reglasSimplificadas';
import { duracionDe, MEDIO_ANCHO, MEDIO_LARGO, type CourtMode, type Formato } from './constants';
import { calcularFrame, MAX_JUGADORES, MAX_PELOTAS, type Frame } from './escenas';
import { tramosDe, velocidadEn } from './ritmo';

const formatos: Formato[] = ['cloth', 'foam'];
const casos = formatos.flatMap((f) => escenasExplicadas.map((e) => [e.id, f] as [CourtMode, Formato]));
const cuadros = (mode: CourtMode, fmt: Formato, paso = 0.02): { t: number; f: Frame }[] => {
  const n = Math.floor(duracionDe(mode, fmt) / paso);
  return Array.from({ length: n }, (_, i) => ({ t: i * paso, f: calcularFrame(mode, i * paso, fmt) }));
};
const notas = (mode: CourtMode, fmt: Formato) => tramosDe(mode, fmt).map((x) => x.nota).join(' | ');
const buscar = (f: Frame, id: string) => f.jugadores.find((j) => j.id === id)!;

/* eslint-disable jest/no-conditional-expect -- se recorre cuadro por cuadro y cada regla aplica a algunos */
describe.each(casos)('%s en %s', (mode, fmt) => {
  const todos = cuadros(mode, fmt);

  it('entra en los lugares reservados y no da posiciones inválidas', () => {
    todos.forEach(({ f }) => {
      expect(f.jugadores.length).toBeLessThanOrEqual(MAX_JUGADORES);
      expect(f.pelotas.length).toBeLessThanOrEqual(MAX_PELOTAS);
      expect([...f.jugadores, ...f.pelotas].every((o) => [o.x, o.y, o.z].every(Number.isFinite))).toBe(true);
      expect(f.pelotas.every((p) => p.y > -0.05)).toBe(true);
    });
  });

  it('nadie se teletransporta ni revive, salvo el que vuelve por una atajada', () => {
    todos.slice(1).forEach(({ f }, i) => {
      const antes = todos[i].f;
      if (f.fundido > 0.9) return; // cambio de situación, tapado por el velo
      f.jugadores.forEach((j) => {
        const previo = antes.jugadores.find((p) => p.id === j.id);
        if (!previo) return;
        expect(Math.hypot(j.x - previo.x, j.z - previo.z)).toBeLessThan(0.4);
        if (previo.estado === 'eliminado' && j.estado === 'vivo') expect(`${mode}:${j.id}`).toBe('catch:rojo4');
      });
      f.pelotas.forEach((p) => {
        const previa = antes.pelotas.find((q) => q.id === p.id);
        // En "las líneas" la pelota cambia de manos entre una jugada y la otra.
        if (previa && mode !== 'linea') expect(Math.hypot(p.x - previa.x, p.z - previa.z)).toBeLessThan(0.5);
      });
    });
  });

  it('cada nota dura lo suficiente para leerla', () => {
    tramosDe(mode, fmt).forEach((x) => {
      expect(x.dura).toBeGreaterThanOrEqual(x.nota.length / 20);
      expect(velocidadEn(mode, fmt, x.desde + 0.01)).toBeGreaterThan(0.4);
    });
  });
});

describe('reglas que muestra la animación', () => {
  it('una pelota sin activar se ataja en Cloth (13.11.1) y no en Foam (13.1.2)', () => {
    expect(notas('apertura', 'cloth')).toMatch(/se la puede atajar/);
    expect(notas('apertura', 'foam')).toMatch(/tampoco se puede atajar/);
  });

  it.each(formatos)('el que vuelve entra por la línea de fondo y no por el costado (%s)', (fmt) => {
    const recorrido = cuadros('catch', fmt).map(({ f }) => buscar(f, 'rojo4'));
    const adentro = recorrido.findIndex((j) => Math.abs(j.x) < MEDIO_LARGO && Math.abs(j.z) < MEDIO_ANCHO);
    expect(adentro).toBeGreaterThan(0);
    expect(recorrido[adentro - 1].x).toBeLessThanOrEqual(-MEDIO_LARGO);
    expect(recorrido[adentro].estado).toBe('eliminado');
    expect(recorrido[recorrido.length - 1].estado).toBe('vivo');
  });

  it('el primero en quedar out queda primero en la cola', () => {
    const final = calcularFrame('gana', 7, 'foam');
    // Caen en este orden: azul0, azul2, azul1. El frente es el más cercano a la línea de fondo.
    const xs = ['azul3', 'azul0', 'azul2', 'azul1'].map((id) => buscar(final, id).x);
    expect(xs).toEqual([...xs].sort((a, b) => b - a));
  });

  it('en el sacrificio el rival queda out recién cuando la pelota le llega, y no revive', () => {
    const todos = cuadros('linea', 'cloth');
    const i = todos.findIndex(({ f }) => buscar(f, 'azul4').estado === 'eliminado');
    const { f } = todos[i];
    expect(Math.abs(f.pelotas[0].x - buscar(f, 'azul4').x)).toBeLessThan(0.6);
    expect(todos.slice(i).every((c) => buscar(c.f, 'azul4').estado === 'eliminado')).toBe(true);
    expect(cuadros('linea', 'foam').every((c) => buscar(c.f, 'azul4').estado === 'vivo')).toBe(true);
  });

  it('la pelota bloqueada sigue viva hasta tocar el piso', () => {
    cuadros('bloqueo', 'cloth').forEach(({ f }) => {
      const p = f.pelotas[1];
      expect(p.muerta).toBe(p.y < 0.01);
    });
  });

  it('por tiempo sólo se gana en Cloth', () => {
    expect(notas('gana', 'cloth')).toMatch(/más jugadores en cancha/);
    expect(notas('gana', 'foam')).toMatch(/no se gana por tiempo/);
  });
});
