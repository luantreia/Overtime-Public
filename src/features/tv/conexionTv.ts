import { socket } from '../../shared/utils/socket';

let usos = 0;

/**
 * El chat y la presencia comparten el socket: se conecta con el primero que lo pide y se corta
 * cuando lo soltó el último. Devuelve la función para soltarlo.
 */
export const tomarConexion = () => {
  usos += 1;
  if (!socket.connected) socket.connect();
  let suelto = false;
  return () => {
    if (suelto) return;
    suelto = true;
    usos -= 1;
    if (usos === 0) socket.disconnect();
  };
};
