import { ordenarSemanales } from './ActividadesOrganizacion';

it('primero la que falta menos; la que ya arrancó hoy pasa al final', () => {
  const a = (nombre: string, diaSemana: string, horaInicio: string) => ({ _id: nombre, nombre, tipo: 'lod', diaSemana, horaInicio, horaFin: '23:59', de: null });
  // Miércoles 30/12/2026, 20:00.
  const orden = ordenarSemanales([a('lunes', 'lunes', '10:00'), a('ya fue', 'miercoles', '19:00'), a('hoy', 'miercoles', '21:00'), a('jueves', 'jueves', '09:00')], new Date(2026, 11, 30, 20));
  expect(orden.map((x) => x.nombre)).toEqual(['hoy', 'jueves', 'lunes', 'ya fue']);
});
