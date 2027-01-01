import { armarFranjas } from './GrillaDelDia';

const a = (id: string, horaInicio: string, horaFin: string) => ({ _id: id, nombre: id, tipo: 'lod', diaSemana: 'lunes', horaInicio, horaFin, de: null });
const ver = (...items: any[]) => armarFranjas(items).map((f) => [f.item._id, f.columna, f.columnas]);

it('las que se pisan van en columnas; la que empieza cuando otra termina no se achica', () => {
  expect(ver(a('c', '20:30', '22:00'), a('a', '19:00', '21:00'), a('b', '20:00', '21:30'), a('d', '22:00', '23:00')))
    .toEqual([['a', 0, 3], ['b', 1, 3], ['c', 2, 3], ['d', 0, 1]]);
});

it('la que termina de madrugada sigue de largo, no va para atrás', () => {
  expect(armarFranjas([a('x', '23:00', '00:30')])[0]).toMatchObject({ inicio: 1380, fin: 1470 });
});
