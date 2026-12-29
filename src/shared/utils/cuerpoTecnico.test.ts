import { esSoloCuerpoTecnico } from './cuerpoTecnico';

describe('esSoloCuerpoTecnico', () => {
  it('separa a quien sólo es entrenador', () => {
    expect(esSoloCuerpoTecnico([{ rol: 'entrenador' }])).toBe(true);
  });

  it('deja entre los jugadores a quien juega y además entrena', () => {
    expect(esSoloCuerpoTecnico([{ rol: 'entrenador' }, { rol: 'jugador' }])).toBe(false);
  });

  it('trata como jugador al contrato viejo sin rol', () => {
    expect(esSoloCuerpoTecnico([{}])).toBe(false);
    expect(esSoloCuerpoTecnico([])).toBe(false);
  });
});
