import { useEffect, useRef, useState } from 'react';
import { socket } from '../../shared/utils/socket';
import { tomarConexion } from './conexionTv';
import { idNavegador } from './interaccionTvService';

/**
 * Avisa qué está mirando esta persona y devuelve cuánta gente hay en cada sala
 * (`tv`, `canal:<_id>`, `vivo:<videoId>`). El servidor sólo informa las que llegan al mínimo.
 */
export const usePresenciaTv = (salas: string[]): Record<string, number> => {
  const [mirando, setMirando] = useState<Record<string, number>>({});
  const clave = salas.join('|');
  const actual = useRef(clave);
  actual.current = clave;

  const avisar = useRef(() => {
    socket.emit(
      'tv:mirar',
      { salas: actual.current ? actual.current.split('|') : [], navegador: idNavegador() },
      (r?: { salas?: Record<string, number> }) => r?.salas && setMirando(r.salas),
    );
  }).current;

  useEffect(() => {
    const alCambiar = (d: { salas: Record<string, number> }) => setMirando(d.salas);
    const alCortarse = () => setMirando({});
    socket.on('connect', avisar); // también al reconectar: el servidor pudo haberse reiniciado
    socket.on('tv:mirando', alCambiar);
    socket.on('disconnect', alCortarse);
    const soltar = tomarConexion();
    return () => {
      socket.emit('tv:salir');
      socket.off('connect', avisar);
      socket.off('tv:mirando', alCambiar);
      socket.off('disconnect', alCortarse);
      soltar();
    };
  }, [avisar]);

  useEffect(() => {
    if (socket.connected) avisar();
  }, [clave, avisar]);

  return mirando;
};
