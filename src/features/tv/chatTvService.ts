import { fetchWithAuth } from '../../utils/apiClient';

export const LARGO_MAXIMO_CHAT = 300;

export interface MensajeChatTv {
  _id: string;
  /** `canal:<_id>`, `tv` (chat general, la vista "Todo"), `vivo:<videoId>` o `video:<_id del item>`. */
  sala: string;
  nombre: string;
  texto: string;
  /** Con 1 reporte queda `reportado` (con aviso); con 3 se borra y no llega más. */
  estado: 'visible' | 'reportado';
  createdAt: string;
  mio: boolean;
  yaReporte: boolean;
}

export const leerChat = (sala: string) => fetchWithAuth<MensajeChatTv[]>(`/chat/${encodeURIComponent(sala)}/mensajes`);

export const escribirEnChat = (sala: string, texto: string) =>
  fetchWithAuth<MensajeChatTv>(`/chat/${encodeURIComponent(sala)}/mensajes`, { method: 'POST', body: { texto } });

export const reportarMensaje = (id: string) =>
  fetchWithAuth<{ estado: 'reportado' | 'borrado' }>(`/chat/mensajes/${id}/reportes`, { method: 'POST' });

export const borrarMensaje = (id: string) => fetchWithAuth<void>(`/chat/mensajes/${id}`, { method: 'DELETE' });

export const reenviarVerificacion = () =>
  fetchWithAuth<{ message: string }>('/auth/verificar-email/reenviar', { method: 'POST' });
