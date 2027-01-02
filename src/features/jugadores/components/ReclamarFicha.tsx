import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../app/providers/AuthContext';
import { useToast } from '../../../shared/components/Toast/ToastProvider';
import { managerUrl } from '../../../shared/utils/managerUrl';
import { registrarEvento } from '../../../shared/observabilidad/medicion';
import { reenviarVerificacion } from '../../auth/services/authService';
import { JugadorService } from '../services/jugadorService';

type Props = {
  jugadorId: string;
  /** Cuenta dueña de la ficha: el uid, o el usuario ya cargado. */
  duenio?: string | { _id?: string; id?: string } | null;
  perfilReclamado?: boolean;
};

const boton =
  'min-h-11 rounded-xl bg-brand-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-100 transition-all hover:bg-brand-700 disabled:opacity-50';
const enlace = 'inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand-700 underline';

/** De quién es la ficha y cómo reclamarla. Una ficha libre pasa a ser de quien la reclama en el momento. */
const ReclamarFicha: React.FC<Props> = ({ jugadorId, duenio, perfilReclamado }) => {
  const { user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [enviando, setEnviando] = useState(false);

  const { data: reclamo, isLoading, refetch } = useQuery({
    queryKey: ['mi-reclamo', user?.id],
    queryFn: () => JugadorService.getMiReclamo(),
    enabled: !!user,
    staleTime: 0,
    retry: false,
    // El email se confirma en otra pestaña: al volver, la ficha ya puede ser suya.
    refetchOnWindowFocus: 'always',
  });

  const duenioId = duenio && typeof duenio === 'object' ? duenio._id ?? duenio.id : duenio;
  const esMia = !!user && (reclamo?.ficha?._id === jugadorId || duenioId === user.id);

  const reclamar = async () => {
    setEnviando(true);
    try {
      const r = await JugadorService.claim(jugadorId);
      registrarEvento('reclamar_ficha', { resultado: r.vinculado ? 'vinculada' : 'pedido' });
      if (r.vinculado) {
        addToast({ type: 'success', title: '¡Esta ficha ya es tuya!' });
        void queryClient.invalidateQueries({ queryKey: ['jugador', jugadorId] });
      } else {
        addToast({ type: 'success', title: 'Pedido enviado' });
      }
    } catch (err: any) {
      addToast({ type: 'error', title: 'No pudimos reclamar la ficha', message: err?.message });
    } finally {
      await refetch();
      setEnviando(false);
    }
  };

  const reenviar = async () => {
    try {
      addToast({ type: 'info', title: 'Confirmá tu email', message: (await reenviarVerificacion()).message });
    } catch (err: any) {
      addToast({ type: 'error', title: 'No pudimos reenviar el mail', message: err?.message });
    }
  };

  if (esMia) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2" role="status">
        <span className="rounded-xl border border-green-100 bg-green-50 px-4 py-2 text-sm font-bold text-green-800">Esta ficha es tuya</span>
        <a href={managerUrl('/dashboard')} className={enlace}>Ir a mi panel</a>
      </div>
    );
  }

  if (duenioId) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-green-100 bg-green-50 px-4 py-2">
          <span className="flex h-2 w-2 rounded-full bg-green-500" aria-hidden="true"></span>
          <span className="text-xs font-bold uppercase tracking-wider text-green-700">Perfil Verificado</span>
        </div>
        <a href={managerUrl('/mi-jugador/buscar')} className={enlace}>¿Es tuyo? Reclamalo</a>
      </div>
    );
  }

  if (perfilReclamado) return null;

  if (!user) {
    return (
      <button
        type="button"
        onClick={() => navigate(`/register?redirect=/jugadores/${jugadorId}`)}
        className={`flex flex-col items-center ${boton}`}
      >
        <span>¿Sos vos? Reclamá tu ficha</span>
        <span className="text-xs font-normal">Creá tu cuenta gratis o iniciá sesión</span>
      </button>
    );
  }

  // Sin saber en qué está su reclamo, el botón podría ofrecer algo que ya pidió. Quien ya tiene ficha no puede tener otra.
  if (isLoading || reclamo?.ficha) return null;

  const pendiente = reclamo?.pendiente;
  if (pendiente) {
    const esEsta = pendiente.jugadorId === jugadorId;
    return (
      <div role="status" className="max-w-xs rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-900 sm:text-left">
        <p className="font-bold">{esEsta ? 'Pedido enviado' : `Ya pediste la ficha de ${pendiente.nombre}`}</p>
        {pendiente.faltaConfirmarEmail ? (
          <>
            <p className="mt-1">Confirmá tu email con el link que te mandamos y la ficha pasa a ser tuya.</p>
            <button type="button" onClick={() => void reenviar()} className="min-h-11 font-semibold underline">Reenviar el mail</button>
          </>
        ) : (
          <>
            <p className="mt-1">Primero responde quien la maneja. Si no contesta en 7 días, decide Overtime.</p>
            <a href={managerUrl('/notificaciones')} className="inline-flex min-h-11 items-center font-semibold underline">Ver mi pedido</a>
          </>
        )}
      </div>
    );
  }

  return (
    <button type="button" onClick={() => void reclamar()} disabled={enviando} className={boton}>
      {enviando ? 'Enviando…' : 'Soy yo, reclamar mi ficha'}
    </button>
  );
};

export default ReclamarFicha;
