import { actividadesDelDia, fechaInicialAgenda } from './CalendarioOrganizacion';

const AHORA = new Date(2027, 0, 6, 20); // miércoles
const semanal = { _id: 's', nombre: 'LOD', tipo: 'lod', diaSemana: 'miercoles', horaInicio: '19:00', horaFin: '21:00', de: null };
const evento = (inicio: Date, fin: Date) => ({ _id: 'e', nombre: 'Copa', tipo: 'evento', fechaInicio: inicio.toISOString(), fechaFin: fin.toISOString(), de: null });
const dias = (agenda: any, lista: string[]) => lista.filter((d) => { const a = actividadesDelDia(agenda, d, AHORA); return a.eventos.length + a.semanales.length > 0; });

it('la semanal aparece en su día, de hoy en adelante', () => {
  expect(dias({ semanales: [semanal], eventos: [] }, ['2026-12-30', '2027-01-06', '2027-01-07', '2027-01-13'])).toEqual(['2027-01-06', '2027-01-13']);
});

it('el evento que termina de madrugada es de un solo día; el largo ocupa todos', () => {
  const lista = ['2027-01-08', '2027-01-09', '2027-01-10', '2027-01-11'];
  expect(dias({ semanales: [], eventos: [evento(new Date(2027, 0, 9, 21), new Date(2027, 0, 10, 2))] }, lista)).toEqual(['2027-01-09']);
  expect(dias({ semanales: [], eventos: [evento(new Date(2027, 0, 9, 10), new Date(2027, 0, 11, 0))] }, lista)).toEqual(['2027-01-09', '2027-01-10']);
});

it('abre en lo próximo; con semanales y sin nada próximo, en hoy; si no, en el último partido', () => {
  const viejo = { id: 'p', fecha: '2026-05-10T23:00:00.000Z' } as any;
  const copa = evento(new Date(2027, 2, 9, 21), new Date(2027, 2, 9, 23));
  expect(fechaInicialAgenda([viejo], { semanales: [semanal], eventos: [copa] }, +AHORA)?.getMonth()).toBe(2);
  expect(fechaInicialAgenda([viejo], { semanales: [semanal], eventos: [] }, +AHORA)).toBeUndefined();
  expect(fechaInicialAgenda([viejo], { semanales: [], eventos: [] }, +AHORA)?.getMonth()).toBe(4);
});
