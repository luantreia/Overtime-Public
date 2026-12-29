import { appDeRegistro, rutaInterna } from './appsUrls';

test('rutaInterna sólo acepta rutas de la propia app', () => {
  ['/jugadores/abc123', '/mi-jugador/buscar?para=otro', '/'].forEach((r) => expect(rutaInterna(r)).toBe(r));
  [null, '', '//evil.com', '/\\evil.com', 'https://evil.com', 'evil.com', '/a\n//b'].forEach((r) => expect(rutaInterna(r)).toBeNull());
});

describe('appDeRegistro: a qué app se vuelve después de crear la cuenta', () => {
  it('reconoce las apps que mandan a registrarse acá', () => {
    expect(appDeRegistro('partido')?.nombre).toBe('Overtime Partido');
    expect(appDeRegistro('manager')?.url).toMatch(/^https?:\/\//);
  });

  it('ignora cualquier otro valor: el parámetro no puede llevar a otro sitio', () => {
    [null, '', 'https://evil.com', 'constructor', '__proto__'].forEach((v) => expect(appDeRegistro(v)).toBeNull());
  });
});
