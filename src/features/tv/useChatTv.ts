import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../../shared/utils/socket';
import { leerChat, type MensajeChatTv } from './chatTvService';

const MAXIMO_EN_PANTALLA = 200;

const ordenar = (ms: MensajeChatTv[]) =>
  [...ms].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a._id.localeCompare(b._id)).slice(-MAXIMO_EN_PANTALLA);

/**
 * Mensajes de una sala en tiempo real. Al (re)conectar vuelve a pedir la lista: lo que pasó
 * mientras no había conexión no llega por el socket.
 *
 * Va con estado propio y no con React Query porque ese caché se guarda en localStorage, y ahí
 * quedarían mensajes que la comunidad ya borró.
 */
export const useChatTv = (sala: string, activo: boolean, usuarioId: string | null) => {
  const [mensajes, setMensajes] = useState<MensajeChatTv[]>([]);
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');

  const salaActual = useRef(sala);
  salaActual.current = sala;
  /**
   * Suma o actualiza un mensaje. Lo que respondió la API pisa a lo que vino por socket. Si se
   * cambió de canal mientras se enviaba, no va: es de la otra sala.
   */
  const poner = useCallback((m: MensajeChatTv) => {
    if (m.sala === salaActual.current) setMensajes((ms) => ordenar([...ms.filter((x) => x._id !== m._id), m]));
  }, []);
  const cambiar = useCallback(
    (id: string, cambios: Partial<MensajeChatTv>) => setMensajes((ms) => ms.map((m) => (m._id === id ? { ...m, ...cambios } : m))),
    [],
  );
  const sacar = useCallback((id: string) => setMensajes((ms) => ms.filter((m) => m._id !== id)), []);

  useEffect(() => {
    if (!activo) return undefined;
    let vigente = true;
    setMensajes([]);
    setEstado('cargando');

    const cargar = async () => {
      try {
        const lista = await leerChat(sala);
        if (!vigente) return;
        const ultimo = lista[lista.length - 1]?.createdAt ?? '';
        // Se conserva lo que entró por socket mientras se pedía la lista.
        setMensajes((ms) => ordenar([...lista, ...ms.filter((m) => m.createdAt > ultimo && !lista.some((x) => x._id === m._id))]));
        setEstado('listo');
      } catch {
        if (vigente) setEstado((e) => (e === 'listo' ? e : 'error'));
      }
    };
    const entrar = () => socket.emit('chat:join', { sala }, () => vigente && void cargar());
    const alMensaje = (d: { sala: string; mensaje: MensajeChatTv }) => {
      // Si ya está, es el propio, que llegó antes por la API con `mio: true`.
      if (d.sala === sala) setMensajes((ms) => (ms.some((m) => m._id === d.mensaje._id) ? ms : ordenar([...ms, d.mensaje])));
    };
    const alReporte = (d: { sala: string; _id: string }) => d.sala === sala && cambiar(d._id, { estado: 'reportado' });
    const alBorrado = (d: { sala: string; _id: string }) => d.sala === sala && sacar(d._id);

    socket.on('connect', entrar);
    socket.on('chat:mensaje', alMensaje);
    socket.on('chat:reportado', alReporte);
    socket.on('chat:borrado', alBorrado);
    void cargar(); // sin esperar al socket: si no conecta, igual se puede leer
    if (socket.connected) entrar();
    else socket.connect();

    return () => {
      vigente = false;
      socket.emit('chat:leave', { sala });
      socket.off('connect', entrar);
      socket.off('chat:mensaje', alMensaje);
      socket.off('chat:reportado', alReporte);
      socket.off('chat:borrado', alBorrado);
      // El chat es lo único que usa este socket en Public.
      socket.disconnect();
    };
    // usuarioId: al entrar o salir de la cuenta cambia qué mensajes son propios.
  }, [sala, activo, usuarioId, cambiar, sacar]);

  return { mensajes, estado, poner, cambiar, sacar };
};
