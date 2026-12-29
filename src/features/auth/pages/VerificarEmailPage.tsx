import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AuthLayout } from 'overtime-kit';
import { verificarEmail } from '../services/authService';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { DT_URL } from '../../../shared/utils/appsUrls';
import { managerUrl } from '../../../shared/utils/managerUrl';

type Estado = 'verificando' | 'ok' | 'error';

/** Destino del link de confirmación (`/verificar-email/:token`), sea cual sea la app donde se creó la cuenta. */
const VerificarEmailPage = () => {
  usePageTitle('Confirmar email');
  const { token } = useParams<{ token: string }>();
  const [estado, setEstado] = useState<Estado>('verificando');
  const [mensaje, setMensaje] = useState('');
  const [ficha, setFicha] = useState<string | null>(null);
  // El token es de un solo uso y StrictMode monta dos veces en desarrollo.
  const yaIntentado = useRef(false);

  useEffect(() => {
    if (yaIntentado.current) return;
    yaIntentado.current = true;
    verificarEmail(token ?? '')
      .then((r) => {
        setFicha(r.ficha?.nombre ?? null);
        setEstado('ok');
      })
      .catch((err: { message?: string }) => {
        setMensaje(err?.message || 'No pudimos confirmar tu email.');
        setEstado('error');
      });
  }, [token]);

  const titulo = { verificando: 'Confirmando tu email…', ok: 'Email confirmado', error: 'No pudimos confirmar tu email' }[estado];

  return (
    <AuthLayout
      marca={<img src="/logo.png" alt="Overtime" className="mb-2 h-20 w-auto" />}
      titulo={titulo}
      pie={
        <Link to="/" className="font-semibold text-brand-300 underline hover:text-brand-200">
          Ir al inicio
        </Link>
      }
    >
      <div role="status" className="text-center text-sm text-slate-100">
        {estado === 'verificando' && <p>Un momento…</p>}
        {estado === 'ok' && !ficha && <p>Listo. Ya podés volver a la app donde estabas.</p>}
        {estado === 'ok' && ficha && (
          <>
            <p>Listo: la ficha de {ficha} ya es tuya.</p>
            <a
              href={managerUrl('/dashboard')}
              className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700"
            >
              Ir a mi panel
            </a>
          </>
        )}
        {estado === 'error' && (
          <>
            <p>{mensaje}</p>
            <p className="mt-2">
              Podés pedir un link nuevo desde{' '}
              <a href={DT_URL} className="font-semibold underline">Overtime DT</a> con tu misma cuenta. Si estabas
              reclamando tu ficha, pedilo desde{' '}
              <a href={managerUrl('/mi-jugador/buscar')} className="font-semibold underline">Overtime Manager</a>.
            </p>
          </>
        )}
      </div>
    </AuthLayout>
  );
};

export default VerificarEmailPage;
