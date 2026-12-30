import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Overlay } from 'overtime-kit';
import { BackButton } from '../../../shared/components';
import { useAuth } from '../../../app/providers/AuthContext';
import { useToast } from '../../../shared/components/Toast/ToastProvider';
import { crearSolicitudEdicion } from '../../solicitudes/services/solicitudesEdicionService';
import { useEquiposSeguidos } from '../../../shared/hooks/useEquiposSeguidos';
import { AfiliacionService } from '../../competencias/services/afiliacionService';
import type { Equipo, RedesSociales } from '../services/equipoService';

interface EquipoHeaderProps {
  equipo: Equipo;
}

const MAX_ADMINS = 3;

const conProtocolo = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

const ENLACE = 'inline-flex h-11 shrink-0 items-center rounded-lg px-3 text-xs font-semibold text-brand-700 hover:bg-brand-50';

const SOCIAL_ICONS: Record<keyof RedesSociales, { label: string; path: React.ReactNode }> = {
  instagram: {
    label: 'Instagram',
    path: (
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.332.014 7.052.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
    ),
  },
  facebook: {
    label: 'Facebook',
    path: (
      <path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a7.94 7.94 0 011.141.195v3.325a8.623 8.623 0 00-.653-.036 26.805 26.805 0 00-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 00-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647z" />
    ),
  },
  twitter: {
    label: 'X / Twitter',
    path: (
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    ),
  },
  tiktok: {
    label: 'TikTok',
    path: (
      <path d="M12.53.02C13.84 0 15.14.01 16.44.02c.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
    ),
  },
  youtube: {
    label: 'YouTube',
    path: (
      <path d="M23.499 6.203a3.01 3.01 0 00-2.119-2.129C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.38.529a3.01 3.01 0 00-2.119 2.129A31.36 31.36 0 000 12a31.36 31.36 0 00.501 5.797 3.01 3.01 0 002.119 2.129c1.875.529 9.38.529 9.38.529s7.505 0 9.38-.529a3.01 3.01 0 002.119-2.129A31.36 31.36 0 0024 12a31.36 31.36 0 00-.501-5.797zM9.545 15.568V8.432L15.818 12z" />
    ),
  },
};

export const EquipoHeader: React.FC<EquipoHeaderProps> = ({ equipo }) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();
  const [actionLoading, setActionLoading] = useState(false);
  const [solicitudEnviada, setSolicitudEnviada] = useState(false);
  const [verInfo, setVerInfo] = useState(false);
  const botonInfo = useRef<HTMLButtonElement>(null);
  const cerrarInfo = () => {
    setVerInfo(false);
    // Overlay no devuelve el foco al cerrarse.
    setTimeout(() => botonInfo.current?.focus(), 0);
  };

  const escudo = equipo.escudo || equipo.imagen;
  const equipoId = equipo._id || equipo.id;
  const { data: afiliadoA = [] } = useQuery({
    queryKey: ['afiliaciones-equipo', equipoId],
    queryFn: () => AfiliacionService.deEquipo(equipoId!),
    enabled: !!equipoId,
  });
  const { sigue, alternar } = useEquiposSeguidos();
  const siguiendo = !!equipoId && sigue(equipoId);
  const esAdmin = user && (
    equipo.administradores?.some((a) => a?.toString() === user.id) ||
    equipo.creadoPor?.toString() === user.id
  );

  const handleRequestAdmin = async () => {
    if (!user || !equipoId) return;
    try {
      setActionLoading(true);
      await crearSolicitudEdicion({
        tipo: 'usuario-solicitar-admin-equipo',
        entidad: equipoId,
        datosPropuestos: { equipoId },
      });
      setSolicitudEnviada(true);
      addToast({
        type: 'success',
        title: 'Solicitud enviada',
        message: 'Tu solicitud para administrar este equipo fue enviada. Un administrador la revisará pronto.',
      });
    } catch (err: any) {
      addToast({ type: 'error', title: 'Error', message: err.message });
    } finally {
      setActionLoading(false);
    }
  };

  const redes = (Object.keys(SOCIAL_ICONS) as (keyof RedesSociales)[]).flatMap((clave) => {
    const url = equipo.redesSociales?.[clave];
    return url ? [{ clave, url: conProtocolo(url), ...SOCIAL_ICONS[clave] }] : [];
  });
  const puedePedirAdmin = !esAdmin && (equipo.administradores?.length ?? 0) < MAX_ADMINS;
  const tieneInfo = puedePedirAdmin || !!equipo.descripcion;
  const datos = [
    equipo.ciudad,
    equipo.pais,
    (equipo.miembros ?? 0) > 0 ? `${equipo.miembros} en el plantel` : null,
  ].filter(Boolean).join(' · ');

  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm sm:gap-x-3 sm:p-3">
      <BackButton fallback="/equipos" label="" aria-label="Volver" className="h-11 w-8 shrink-0 justify-center text-lg" />
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-100 bg-slate-50 text-xl font-bold text-muted sm:h-16 sm:w-16 sm:text-2xl">
        {escudo ? <img src={escudo} alt="" className="h-full w-full object-contain" /> : equipo.nombre.charAt(0)}
      </div>
      <div className="min-w-0 flex-1">
        <h1 className="line-clamp-2 break-words text-base font-extrabold leading-tight text-slate-900 sm:text-2xl">{equipo.nombre}</h1>
        {(datos || equipo.fechaDisolucion) && (
          <p className="truncate text-xs text-slate-500 sm:text-sm">
            {equipo.fechaDisolucion && <strong className="font-semibold text-slate-700">Disuelto{datos && ' · '}</strong>}
            {datos}
          </p>
        )}
      </div>

      {(redes.length > 0 || equipo.sitioWeb || tieneInfo) && (
        <div className="order-last flex w-full items-center gap-1 sm:order-none sm:w-auto">
          {redes.map(({ clave, url, label, path }) => (
            <a
              key={clave}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              title={label}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-brand-50 hover:text-brand-600"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5" aria-hidden="true">
                {path}
              </svg>
            </a>
          ))}
          {equipo.sitioWeb && (
            <a href={conProtocolo(equipo.sitioWeb)} target="_blank" rel="noopener noreferrer" className={ENLACE}>
              Web
            </a>
          )}
          {tieneInfo && (
            <button ref={botonInfo} type="button" onClick={() => setVerInfo(true)} className={`${ENLACE} ml-auto sm:ml-0`}>
              Info
            </button>
          )}
        </div>
      )}

      {equipoId && (
        <button
          type="button"
          onClick={() => {
            const ahora = alternar({ id: equipoId, nombre: equipo.nombre, escudo: escudo || undefined });
            addToast({
              type: 'success',
              message: ahora ? `Seguís a ${equipo.nombre}: sus partidos aparecen en el inicio.` : `Dejaste de seguir a ${equipo.nombre}.`,
            });
          }}
          aria-pressed={siguiendo}
          className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition ${
            siguiendo
              ? 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700'
              : 'border-slate-300 bg-white text-slate-800 hover:border-brand-600 hover:text-brand-700'
          }`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 24 24" fill={siguiendo ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.5a.56.56 0 011.04 0l2.13 5.11 5.52.44c.5.04.7.66.32.99l-4.2 3.6 1.28 5.38a.56.56 0 01-.84.61L12 16.77l-4.73 2.86a.56.56 0 01-.84-.61l1.28-5.38-4.2-3.6a.56.56 0 01.32-.99l5.52-.44 2.13-5.11z" />
          </svg>
          {siguiendo ? 'Siguiendo' : 'Seguir'}
        </button>
      )}

      {/* Renglón propio: al lado del nombre, en el celular no entra. */}
      {afiliadoA.length > 0 && (
        <p className="order-last w-full truncate px-2 text-xs leading-8 text-slate-600 sm:text-sm">
          Afiliado a{' '}
          {afiliadoA.map((o, i) => (
            <React.Fragment key={o._id}>
              {i > 0 && ', '}
              <Link to={`/organizaciones/${o._id}`} className="font-semibold text-brand-700 hover:underline">{o.nombre}</Link>
            </React.Fragment>
          ))}
        </p>
      )}

      <Overlay isOpen={verInfo} onClose={cerrarInfo} presentacion="sheet" title={equipo.nombre}>
        <div className="space-y-4 p-4 text-sm text-slate-600">
          {equipo.descripcion && <p className="whitespace-pre-line">{equipo.descripcion}</p>}
          {puedePedirAdmin && (
            <section className="space-y-3">
              <h3 className="font-semibold text-slate-900">¿Sos responsable de este equipo?</h3>
              {solicitudEnviada ? (
                <p className="font-semibold text-green-700">Solicitud enviada</p>
              ) : (
                <>
                  <p>Podés solicitar administración para mantener el perfil actualizado.</p>
                  <button
                    type="button"
                    onClick={user ? handleRequestAdmin : () => navigate(`/register?redirect=/equipos/${equipoId}`)}
                    disabled={actionLoading}
                    className="min-h-[44px] w-full rounded-lg bg-brand-600 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-50"
                  >
                    {!user ? 'Registrate para solicitarlo' : actionLoading ? 'Enviando...' : 'Solicitar administración'}
                  </button>
                </>
              )}
            </section>
          )}
        </div>
      </Overlay>
    </header>
  );
};
