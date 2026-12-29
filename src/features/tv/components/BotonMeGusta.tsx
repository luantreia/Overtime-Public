import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { HeartIcon } from '@heroicons/react/24/solid';
import { HeartIcon as HeartIconVacio } from '@heroicons/react/24/outline';
import { useAuth } from '../../../app/providers/AuthContext';
import { useToast } from '../../../shared/components/Toast/ToastProvider';

type Props = {
  gusta: boolean;
  cantidad: number;
  onCambiar: (gusta: boolean) => Promise<void>;
};

/** Me gusta del video en pantalla. Sin cuenta, lleva a iniciar sesión y vuelve al mismo lugar. */
const BotonMeGusta: React.FC<Props> = ({ gusta, cantidad, onCambiar }) => {
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [enviando, setEnviando] = useState(false);

  const tocar = async () => {
    if (enviando) return;
    if (!user) {
      navigate('/login', { state: { from: { pathname: `${location.pathname}${location.search}` } } });
      return;
    }
    setEnviando(true);
    try {
      await onCambiar(!gusta);
    } catch {
      addToast({ type: 'error', title: 'No se pudo guardar', message: 'Probá de nuevo en un momento.' });
    } finally {
      setEnviando(false);
    }
  };

  const Icono = gusta ? HeartIcon : HeartIconVacio;
  const total = cantidad > 0 ? `, ${cantidad.toLocaleString('es-AR')} en total` : '';
  return (
    <button
      type="button"
      onClick={tocar}
      aria-pressed={gusta}
      aria-label={`${user ? 'Me gusta' : 'Iniciá sesión para marcar Me gusta'}${total}`}
      title={user ? 'Me gusta' : 'Iniciá sesión para marcar Me gusta'}
      className="flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-lg px-2 hover:bg-white/10"
    >
      <Icono className={`h-5 w-5 ${gusta ? 'text-red-500' : ''}`} aria-hidden="true" />
      {cantidad > 0 && <span className="text-xs font-semibold tabular-nums" aria-hidden="true">{cantidad.toLocaleString('es-AR')}</span>}
    </button>
  );
};

export default BotonMeGusta;
