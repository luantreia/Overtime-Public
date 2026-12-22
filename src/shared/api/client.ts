// Public page API client (reads base URL from env and shares auth keys)
const ACCESS_TOKEN_KEY = 'overtime_token';
const API_BASE_URL = process.env.REACT_APP_API_URL || 'https://overtime-ddyl.onrender.com/api';

/**
 * Agrega el código de soporte al mensaje de error: los primeros 8 caracteres del X-Request-Id
 * del backend. Quien reporta un problema lo pasa, y se busca en los logs por ese prefijo.
 */
const conCodigoSoporte = (mensaje: string, respuesta: Response): string => {
  const id = respuesta.headers.get('X-Request-Id');
  return id ? `${mensaje} (código: ${id.slice(0, 8)})` : mensaje;
};

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

async function request<T>(
  path: string,
  options: { method?: HttpMethod; body?: any; auth?: boolean } = {}
): Promise<T> {
  const { method = 'GET', body, auth = false } = options;
  const headers: Record<string, string> = {};

  // Content-Type only when body is plain object
  const isPlainBody = body !== undefined && !(body instanceof FormData) && !(body instanceof URLSearchParams) && !(body instanceof Blob);
  if (isPlainBody) headers['Content-Type'] = 'application/json';

  if (auth) {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY);
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: isPlainBody ? JSON.stringify(body) : body,
  });

  if (!res.ok) {
    let message = `Error ${res.status}`;
    try {
      const ct = res.headers.get('Content-Type') || '';
      if (ct.includes('application/json')) {
        const err = await res.json();
        message = err.message || err.error || message;
      } else {
        const txt = await res.text();
        if (txt) message = txt;
      }
    } catch {}
    throw new Error(conCodigoSoporte(message, res));
  }

  return res.status === 204 ? (undefined as unknown as T) : res.json();
}

export interface PublicInsights {
  totals: { jugadores: number; equipos: number; partidos: number; organizaciones: number };
  destacados: { jugadores: any[]; partidosRecientes: any[] };
}

export interface SolicitudEdicion {
  id: string;
  tipo: string;
  entidad: string;
  entidadId: string;
  estado: string;
}

export const api = {
  insights: () => request<PublicInsights>(`/public/insights`),
  publicJugadores: (page = 1, pageSize = 20) =>
    request<{ data: any[]; meta: any }>(`/public/jugadores?page=${page}&pageSize=${pageSize}`),
  publicEquipos: (page = 1, pageSize = 20) =>
    request<{ data: any[]; meta: any }>(`/public/equipos?page=${page}&pageSize=${pageSize}`),
  register: (payload: { nombre: string; email: string; password: string }) =>
    request<{ user: any; accessToken: string; refreshToken: string }>(`/auth/registro`, {
      method: 'POST',
      body: payload,
    }),
  // El canje de invitaciones por token se mudó a Overtime-Manager, que es la app del jugador.
  // Acá vivían `getClaimInvite` y `claimWithToken`; se borran para que nadie vuelva a colgar
  // una pantalla de canje de este portal, que no tiene sesión. La ruta /claim/:token sigue
  // existiendo pero sólo redirige (ver ClaimRedirect).
  //
  // Ojo con no confundirlo con `jugador-claim`, que es otra cosa y sigue vigente: la solicitud
  // de un usuario YA logueado para reclamar un perfil desde el portal.
  solicitarCrearEntidad: (payload: { tipo: string; nombre: string }) =>
    request<SolicitudEdicion>(`/solicitud-edicion`, {
      method: 'POST',
      body: {
        tipo: `usuario-crear-${payload.tipo}`,
        entidad: payload.tipo,
        datosPropuestos: { nombre: payload.nombre },
      },
      auth: true,
    }),
  solicitarAdminEntidad: (payload: { tipo: string; entidadId: string }) =>
    request<SolicitudEdicion>(`/solicitud-edicion`, {
      method: 'POST',
      body: {
        tipo: `usuario-solicitar-admin-${payload.tipo}`,
        entidad: payload.tipo,
        entidadId: payload.entidadId,
      },
      auth: true,
    }),
};

export default api;
