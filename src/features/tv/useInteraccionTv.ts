import { useCallback, useEffect, type RefObject } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../app/providers/AuthContext';
import type { YTPlayer } from '../../shared/utils/youtubeIframeApi';
import { leerMeGusta, leerNumeros, marcarMeGusta, sumarReproduccion, type NumerosVideo } from './interaccionTvService';

type Numeros = Record<string, NumerosVideo>;
const CLAVE_NUMEROS = ['tv', 'numeros'];
const claveMeGusta = (uid?: string) => ['tv', 'me-gusta', uid ?? null];
const SIN_NUMEROS: Numeros = {};
const NINGUNO: string[] = [];

export const SEGUNDOS_REPRODUCCION = 30;

const conCambio = (id: string, cambio: (n: NumerosVideo) => Partial<NumerosVideo>) => (ns: Numeros | undefined) => {
  const n = ns?.[id] ?? { vistas: 0, meGusta: 0 };
  return { ...ns, [id]: { ...n, ...cambio(n) } };
};

/** Reproducciones y me gusta de los videos de la TV, y los que marcó la cuenta. */
export const useInteraccionTv = () => {
  const { user } = useAuth();
  const uid = user?.id;
  const cliente = useQueryClient();
  const { data: numeros = SIN_NUMEROS } = useQuery<Numeros>({
    queryKey: CLAVE_NUMEROS,
    queryFn: leerNumeros,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
  const { data: meGustan = NINGUNO } = useQuery<string[]>({
    queryKey: claveMeGusta(uid),
    queryFn: leerMeGusta,
    enabled: Boolean(uid),
    staleTime: 5 * 60_000,
  });

  const alternarMeGusta = useCallback(
    async (id: string, gusta: boolean) => {
      const r = await marcarMeGusta(id, gusta);
      // Una consulta que salió antes del cambio no puede pisarlo al volver.
      await Promise.all([cliente.cancelQueries({ queryKey: CLAVE_NUMEROS }), cliente.cancelQueries({ queryKey: claveMeGusta(uid) })]);
      cliente.setQueryData<Numeros>(CLAVE_NUMEROS, conCambio(id, () => ({ meGusta: r.meGusta })));
      cliente.setQueryData<string[]>(claveMeGusta(uid), (ids = []) => [...(r.gusta ? [id] : []), ...ids.filter((x) => x !== id)]);
    },
    [cliente, uid],
  );

  return { numeros, meGustan, alternarMeGusta };
};

/**
 * Cuenta una reproducción de `id` a los 30 segundos vistos de verdad: en pausa o cargando no
 * suma. `null` = no se está mirando nada. Que sea una por persona y día lo decide el backend.
 */
export const useContarReproduccion = (player: RefObject<YTPlayer | null>, id: string | null) => {
  const cliente = useQueryClient();
  useEffect(() => {
    if (!id) return undefined;
    let vistos = 0;
    const t = window.setInterval(() => {
      if (!window.YT || player.current?.getPlayerState?.() !== window.YT.PlayerState.PLAYING) return;
      vistos += 1;
      if (vistos < SEGUNDOS_REPRODUCCION) return;
      window.clearInterval(t);
      sumarReproduccion(id)
        .then((r) => {
          if (r.contada) cliente.setQueryData<Numeros>(CLAVE_NUMEROS, conCambio(id, (n) => ({ vistas: n.vistas + 1 })));
        })
        .catch((e) => console.warn('[Overtime TV] no se pudo contar la reproducción', e));
    }, 1000);
    return () => window.clearInterval(t);
  }, [player, id, cliente]);
};
