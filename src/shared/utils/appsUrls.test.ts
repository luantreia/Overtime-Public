import { appDeRegistro } from './appsUrls';

describe('appDeRegistro: a qué app se vuelve después de crear la cuenta', () => {
  it('reconoce las apps que mandan a registrarse acá', () => {
    expect(appDeRegistro('partido')?.nombre).toBe('Overtime Partido');
    expect(appDeRegistro('manager')?.url).toMatch(/^https?:\/\//);
  });

  it('ignora cualquier otro valor: el parámetro no puede llevar a otro sitio', () => {
    [null, '', 'https://evil.com', 'constructor', '__proto__'].forEach((v) => expect(appDeRegistro(v)).toBeNull());
  });
});
