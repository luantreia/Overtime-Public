import { cerrarSesionCompartida, compartirSesion, reiniciarSiCambioLaCuenta, sincronizarSesion } from './sesionCompartida';

const jwt = (sub: string, dias = 30) => `x.${btoa(JSON.stringify({ sub, exp: Date.now() / 1000 + dias * 86400 }))}.x`;
const entrar = (sub: string, dias = 30) => {
  localStorage.setItem('overtime_token', jwt(sub, dias));
  localStorage.setItem('overtime_refresh_token', `r-${sub}`);
};
const token = () => localStorage.getItem('overtime_token');

// Servidor de mentira: `cookie` es la sesión del dominio, común a todas las apps.
let cookie: string | null;
let caido: boolean;
const ubicacion = window.location;
const reload = jest.fn();
const enDominio = (hostname: string) =>
  Object.defineProperty(window, 'location', { configurable: true, value: { hostname, reload } });

beforeEach(() => {
  cookie = null;
  caido = false;
  reload.mockClear();
  localStorage.clear();
  enDominio('manager.overtimedodgeball.com');
  global.fetch = jest.fn(async (_url: string, init: RequestInit) => {
    if (caido) throw new Error('sin red');
    if (init.method === 'DELETE') {
      cookie = null;
      return { ok: true };
    }
    const { refreshToken } = JSON.parse(init.body as string);
    if (refreshToken) cookie = refreshToken.replace('r-', '');
    const sesion = cookie && { user: { id: cookie }, accessToken: jwt(cookie), refreshToken: `r-${cookie}` };
    return { ok: true, json: async () => ({ sesion }) };
  }) as unknown as typeof fetch;
});
afterAll(() => Object.defineProperty(window, 'location', { configurable: true, value: ubicacion }));

it('entra con la sesión abierta en otra app', async () => {
  cookie = 'ana';
  const r = await sincronizarSesion();
  expect(r).toMatchObject({ tipo: 'abierta', sesion: { user: { id: 'ana' } } });
  expect(token()).toBeTruthy();
});

it('comparte una sesión de antes, sin volver a pedir la contraseña', async () => {
  entrar('ana');
  expect((await sincronizarSesion()).tipo).toBe('igual');
  expect(cookie).toBe('ana');
});

it('se cierra si se cerró en otra app', async () => {
  entrar('ana');
  await sincronizarSesion();
  cookie = null;
  expect((await sincronizarSesion()).tipo).toBe('cerrada');
  expect(token()).toBeNull();
});

it('un corte de red no cierra la sesión', async () => {
  entrar('ana');
  await sincronizarSesion();
  caido = true;
  expect((await sincronizarSesion()).tipo).toBe('igual');
  expect(token()).toBeTruthy();
});

it('si el cierre no llegó al servidor, no vuelve a entrar solo', async () => {
  cookie = 'ana';
  await sincronizarSesion();
  caido = true;
  ['overtime_token', 'overtime_refresh_token'].forEach((k) => localStorage.removeItem(k));
  cerrarSesionCompartida();
  await sincronizarSesion();
  caido = false;
  expect((await sincronizarSesion()).tipo).toBe('cerrada');
  expect(cookie).toBeNull();
});

it('cerrar mientras se consulta gana el cierre', async () => {
  cookie = 'ana';
  const consulta = sincronizarSesion();
  await Promise.resolve(); // que la consulta ya haya salido
  expect(global.fetch).toHaveBeenCalledTimes(1);
  cerrarSesionCompartida();
  expect((await consulta).tipo).toBe('igual');
  await sincronizarSesion();
  expect(token()).toBeNull();
  expect(cookie).toBeNull();
});

it('al entrar con otra cuenta sin red, después manda la nueva', async () => {
  cookie = 'ana';
  await sincronizarSesion();
  caido = true;
  entrar('beto');
  compartirSesion('r-beto');
  await sincronizarSesion();
  caido = false;
  expect((await sincronizarSesion()).tipo).toBe('igual');
  expect(cookie).toBe('beto');
});

it('renueva los tokens cuando les queda poco', async () => {
  cookie = 'ana';
  entrar('ana', 3);
  expect((await sincronizarSesion()).tipo).toBe('abierta');
});

it('si la pantalla quedó con otra cuenta, empieza de cero', async () => {
  entrar('ana');
  await sincronizarSesion();
  expect(reiniciarSiCambioLaCuenta('ana')).toBe(false);
  cookie = 'beto';
  await sincronizarSesion();
  expect(reiniciarSiCambioLaCuenta('ana')).toBe(true);
  expect(reload).toHaveBeenCalledTimes(1);
});

it('sin cuenta en pantalla, o ya cerrada, no reinicia', () => {
  entrar('ana');
  expect(reiniciarSiCambioLaCuenta(null)).toBe(false);
  localStorage.clear();
  expect(reiniciarSiCambioLaCuenta('ana')).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});

it('fuera del dominio propio no hace nada', async () => {
  enDominio('localhost');
  cookie = 'ana';
  expect((await sincronizarSesion()).tipo).toBe('igual');
  compartirSesion('r-ana');
  cerrarSesionCompartida();
  expect(global.fetch).not.toHaveBeenCalled();
});
