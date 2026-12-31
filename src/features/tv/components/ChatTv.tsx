import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChatBubbleLeftRightIcon, ExclamationTriangleIcon, FlagIcon, PaperAirplaneIcon, TrashIcon } from '@heroicons/react/24/solid';
import { useAuth } from '../../../app/providers/AuthContext';
import { useConfirm, useToast } from '../../../shared/components/Toast/ToastProvider';
import {
  LARGO_MAXIMO_CHAT,
  borrarMensaje,
  escribirEnChat,
  reenviarVerificacion,
  reportarMensaje,
  type MensajeChatTv,
} from '../chatTvService';
import { useChatTv } from '../useChatTv';

type ErrorApi = Error & { details?: { error?: string; codigo?: string } };
const mensajeDe = (e: unknown) => (e as ErrorApi).details?.error ?? 'No se pudo conectar. Probá de nuevo.';
const codigoDe = (e: unknown) => (e as ErrorApi).details?.codigo;

/** La hora sola si es de hoy; si no, también el día. */
const cuando = (f: string) => {
  const d = new Date(f);
  const hora = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return d.toDateString() === new Date().toDateString() ? hora : `${d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })} ${hora}`;
};
const esEscritorio = () => typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1024px)').matches;

type Props = {
  /** `canal:<_id>`, `tv`, `vivo:<videoId>` o `video:<_id>`. */
  sala: string;
  titulo: string;
  /** On demand: los comentarios pueden contar el resultado, así que se muestran recién a pedido. */
  taparPorSpoilers?: boolean;
  /** Alto del chat abierto. */
  className?: string;
};

/**
 * Chat público de Overtime TV. Leer es libre, escribir pide cuenta y reportar, además, el email
 * confirmado. Modera la comunidad: 1 reporte deja el mensaje con aviso y 3 lo borran. El Super
 * Admin puede borrar cualquiera.
 * En el celular arranca plegado para no tapar el catálogo; en escritorio está siempre abierto.
 */
const ChatTv: React.FC<Props> = ({ sala, titulo, taparPorSpoilers = false, className = '' }) => {
  const { user } = useAuth();
  const { addToast } = useToast();
  const confirmar = useConfirm();
  const location = useLocation();
  const [abierto, setAbierto] = useState(esEscritorio);
  /** Sala que la persona eligió destapar: al pasar a otro partido vuelve a estar tapada. */
  const [destapada, setDestapada] = useState<string | null>(null);
  const tapado = taparPorSpoilers && destapada !== sala;
  const { mensajes, estado, poner, cambiar, sacar } = useChatTv(sala, abierto && !tapado, user?.id ?? null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [faltaVerificar, setFaltaVerificar] = useState(false);

  // --- Scroll: sigue la charla salvo que la persona haya subido a leer ----------------------
  const lista = useRef<HTMLDivElement>(null);
  const alFinal = useRef(true);
  const [hayNuevos, setHayNuevos] = useState(false);
  const irAlFinal = () => {
    if (lista.current) lista.current.scrollTop = lista.current.scrollHeight;
    alFinal.current = true;
    setHayNuevos(false);
  };
  const alScrollear = () => {
    const el = lista.current;
    if (!el) return;
    alFinal.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    if (alFinal.current) setHayNuevos(false);
  };
  const ultimoId = mensajes[mensajes.length - 1]?._id;
  useEffect(() => {
    if (!ultimoId) return;
    if (alFinal.current) irAlFinal();
    else setHayNuevos(true);
  }, [ultimoId]);
  useEffect(() => {
    alFinal.current = true;
    setHayNuevos(false);
  }, [sala, abierto]);

  const alFallar = (e: unknown) => {
    if (codigoDe(e) === 'email_sin_verificar') setFaltaVerificar(true);
    else setError(mensajeDe(e));
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const m = await escribirEnChat(sala, texto);
      alFinal.current = true;
      poner(m);
      setTexto('');
    } catch (err) {
      alFallar(err);
    } finally {
      setEnviando(false);
    }
  };

  const reportar = async (m: MensajeChatTv) => {
    const ok = await confirmar({
      title: 'Reportar mensaje',
      message: `¿Reportar el mensaje de ${m.nombre}? Queda marcado con un aviso, y si lo reportan 3 personas se borra.`,
      confirmLabel: 'Reportar',
      cancelLabel: 'Cancelar',
    });
    if (!ok) return;
    setError(null);
    try {
      const r = await reportarMensaje(m._id);
      setFaltaVerificar(false);
      if (r.estado === 'borrado') sacar(m._id);
      else cambiar(m._id, { estado: 'reportado', yaReporte: true });
      addToast({ type: 'success', title: 'Gracias por avisar', message: r.estado === 'borrado' ? 'El mensaje se borró.' : 'El mensaje quedó con aviso.' });
    } catch (err) {
      if (codigoDe(err) === 'no_existe') sacar(m._id);
      else alFallar(err);
    }
  };

  const borrar = async (m: MensajeChatTv) => {
    const ok = await confirmar({ title: 'Borrar mensaje', message: m.mio ? '¿Borrar tu mensaje para todos?' : `¿Borrar el mensaje de ${m.nombre} para todos?`, confirmLabel: 'Borrar', cancelLabel: 'Cancelar', danger: true });
    if (!ok) return;
    try {
      await borrarMensaje(m._id);
      sacar(m._id);
    } catch (err) {
      if (codigoDe(err) === 'no_existe') sacar(m._id);
      else alFallar(err);
    }
  };

  const reenviar = async () => {
    try {
      addToast({ type: 'info', title: 'Confirmá tu email', message: (await reenviarVerificacion()).message });
    } catch (err) {
      setError(mensajeDe(err));
    }
  };

  return (
    <section
      aria-labelledby="tv-chat-titulo"
      className={`flex min-w-0 flex-col overflow-hidden rounded-xl bg-slate-900 text-slate-100 ring-1 ring-white/10 ${abierto ? className : ''}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2">
        <h2 id="tv-chat-titulo" className="flex min-w-0 items-center gap-2 text-sm font-bold">
          <ChatBubbleLeftRightIcon className="h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
          <span className="truncate">{titulo}</span>
        </h2>
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          aria-expanded={abierto}
          className="min-h-[36px] shrink-0 rounded-lg px-3 text-xs font-semibold text-slate-200 hover:bg-white/10 lg:hidden"
        >
          {abierto ? 'Ocultar' : 'Abrir chat'}
        </button>
      </div>

      {abierto && tapado && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-6 text-center text-sm text-slate-200">
          <p>Los comentarios pueden contar cómo termina el partido.</p>
          <button type="button" onClick={() => setDestapada(sala)} className="min-h-[44px] rounded-lg bg-white/10 px-4 text-sm font-semibold hover:bg-white/20">
            Ver comentarios
          </button>
        </div>
      )}

      {abierto && !tapado && (
        <>
          <div className="relative min-h-0 flex-1">
            <div ref={lista} onScroll={alScrollear} role="log" aria-label="Mensajes del chat" className="h-full overflow-y-auto overscroll-contain px-2 py-2">
              {mensajes.length === 0 && (
                <p className="px-2 py-6 text-center text-sm text-slate-300">
                  {estado === 'cargando' && 'Cargando el chat…'}
                  {estado === 'error' && 'No pudimos cargar el chat. Se reintenta solo al reconectar.'}
                  {estado === 'listo' && 'Todavía no escribió nadie. ¡Arrancá la charla!'}
                </p>
              )}
              <ul className="space-y-0.5">
                {mensajes.map((m) => (
                  <li key={m._id} className="flex items-start gap-1 rounded-lg px-2 py-1 text-sm hover:bg-white/5">
                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span className={`font-bold ${m.mio ? 'text-red-300' : 'text-brand-300'}`}>{m.nombre}</span>{' '}
                      <time dateTime={m.createdAt} className="text-2xs tabular-nums text-slate-400">{cuando(m.createdAt)}</time>
                      <p>{m.texto}</p>
                      {m.estado === 'reportado' && (
                        <p className="mt-0.5 flex items-center gap-1 text-2xs font-semibold text-amber-300">
                          <ExclamationTriangleIcon className="h-3 w-3 shrink-0" aria-hidden="true" /> Reportado por la comunidad
                        </p>
                      )}
                    </div>
                    {(m.mio || user?.rol === 'admin') && (
                      <button type="button" onClick={() => void borrar(m)} aria-label={m.mio ? 'Borrar mi mensaje' : `Borrar mensaje de ${m.nombre}`} title="Borrar" className="shrink-0 rounded p-2 text-slate-400 hover:bg-white/10 hover:text-white">
                        <TrashIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    {user && !m.mio && (
                        <button
                          type="button"
                          onClick={() => void reportar(m)}
                          disabled={m.yaReporte}
                          aria-label={m.yaReporte ? `Ya reportaste este mensaje de ${m.nombre}` : `Reportar mensaje de ${m.nombre}`}
                          title={m.yaReporte ? 'Ya lo reportaste' : 'Reportar'}
                          className="shrink-0 rounded p-2 text-slate-400 hover:bg-white/10 hover:text-white disabled:text-amber-300"
                        >
                          <FlagIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            {hayNuevos && (
              <button type="button" onClick={irAlFinal} className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-950 shadow-lg">
                Mensajes nuevos ↓
              </button>
            )}
          </div>

          <div className="border-t border-white/10 p-2">
            {error && <p role="alert" className="px-2 pb-2 text-xs text-red-300">{error}</p>}
            {faltaVerificar && (
              <p role="alert" className="px-2 pb-2 text-xs text-amber-200">
                Para reportar tenés que confirmar tu email.{' '}
                <button type="button" onClick={() => void reenviar()} className="font-semibold underline">Reenviar el mail</button>
              </p>
            )}
            {user ? (
              <form onSubmit={enviar} className="flex items-center gap-2">
                <input
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  maxLength={LARGO_MAXIMO_CHAT}
                  aria-label="Escribir en el chat"
                  placeholder="Escribí un mensaje"
                  autoComplete="off"
                  // 16px: con menos, iOS hace zoom al enfocar.
                  className="min-w-0 flex-1 rounded-lg border-0 bg-white/10 px-3 py-2 text-base text-white placeholder:text-slate-400 focus:ring-2 focus:ring-brand-400"
                />
                <button type="submit" disabled={enviando || !texto.trim()} aria-label="Enviar" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40">
                  <PaperAirplaneIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <Link
                to="/login"
                state={{ from: { pathname: `${location.pathname}${location.search}` } }}
                className="block rounded-lg bg-white/10 px-3 py-2 text-center text-sm font-semibold hover:bg-white/20"
              >
                Iniciá sesión para escribir
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  );
};

// TvPage se redibuja cada segundo por el reloj de la grilla.
export default React.memo(ChatTv);
