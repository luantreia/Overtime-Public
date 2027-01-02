import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
  QuestionMarkCircleIcon,
} from '@heroicons/react/24/solid';
import { usePageTitle } from '../../../shared/hooks/usePageTitle';
import { escenasExplicadas } from '../data/reglasSimplificadas';
import { Court3DScene } from '../components/court3d/Court3DScene';
import { CierreReglas, PanelAyuda, PanelDiferencias, Referencias } from '../components/PanelesReglas';
import { registrarEvento } from '../../../shared/observabilidad/medicion';
import type { Decision } from '../components/court3d/constants';
import type { FormatoDodgeball } from '../types';

// Umbral mínimo de arrastre (px) para que un touch cuente como swipe y no como toque.
const SWIPE_THRESHOLD = 40;

const FORMATOS: { valor: FormatoDodgeball; nombre: string; activo: string }[] = [
  { valor: 'cloth', nombre: 'Cloth', activo: 'bg-amber-100 text-amber-800' },
  { valor: 'foam', nombre: 'Foam', activo: 'bg-sky-100 text-sky-800' },
];

const OPCIONES: { valor: Decision; nombre: string }[] = [
  { valor: 'atajar', nombre: 'Atajarla' },
  { valor: 'esquivar', nombre: 'Esquivarla' },
  { valor: 'bloquear', nombre: 'Bloquearla' },
];

// El que sólo mira no se queda trabado: pasado este tiempo la animación sigue con la atajada.
const ESPERA_DECISION = 8000;

const BOTON = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full';
const BOTON_SUAVE = `${BOTON} border border-slate-300 bg-white text-slate-600 active:bg-slate-100`;

const ULTIMA = escenasExplicadas.length - 1;

const ComoSeJuegaPage: React.FC = () => {
  usePageTitle('Cómo se juega al dodgeball: reglas básicas', { description: 'Cómo se juega al dodgeball, explicado en jugadas animadas: cantidad de jugadores, pelotas, cancha, eliminaciones, atrapadas y cómo se gana un set, en foam y cloth.' });
  const [menosMovimiento] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [abierta, setAbierta] = useState(0);
  const [formato, setFormato] = useState<FormatoDodgeball>('foam');
  const [corriendo, setCorriendo] = useState(!menosMovimiento);
  const [reinicio, setReinicio] = useState(0);
  const [nota, setNota] = useState('');
  const [terminado, setTerminado] = useState(false);
  const [panel, setPanel] = useState<'ayuda' | 'diferencias' | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [preguntando, setPreguntando] = useState(false);
  const vistas = useRef(new Set<string>());
  const touchStartX = useRef<number | null>(null);
  const relleno = useRef<HTMLSpanElement>(null);
  const abridor = useRef<HTMLElement | null>(null);

  const escena = escenasExplicadas[abierta];

  // Ir a la jugada que ya está abierta la reinicia.
  const irA = useCallback((i: number) => {
    setTerminado(false);
    setDecision(null);
    setPreguntando(false);
    setAbierta(Math.min(ULTIMA, Math.max(0, i)));
    setReinicio((v) => v + 1);
  }, []);

  const alTerminar = useCallback(() => {
    if (decision === 'esquivar' || decision === 'bloquear') {
      // Nadie se va sin ver la regla: después de la otra respuesta se muestra la atajada.
      setDecision('atajar');
      setReinicio((v) => v + 1);
    } else if (abierta < ULTIMA) irA(abierta + 1);
    else {
      setTerminado(true);
      registrarEvento('reglas_completado', { formato });
    }
  }, [abierta, decision, formato, irA]);

  const preguntar = useCallback(() => setPreguntando(true), []);

  const decidir = useCallback((valor: Decision, eligio = true) => {
    setDecision(valor);
    setPreguntando(false);
    setCorriendo(true);
    registrarEvento('reglas_decision', { opcion: eligio ? valor : 'sin_elegir' });
  }, []);

  useEffect(() => {
    if (!preguntando || !corriendo || panel !== null) return undefined;
    const espera = window.setTimeout(() => decidir('atajar', false), ESPERA_DECISION);
    return () => window.clearTimeout(espera);
  }, [preguntando, corriendo, panel, decidir]);

  // Una vez por visita y por jugada: muestra en cuál se va la gente.
  useEffect(() => {
    if (vistas.current.has(escena.id)) return;
    vistas.current.add(escena.id);
    registrarEvento('reglas_jugada', { jugada: `${abierta + 1}_${escena.id}` });
  }, [abierta, escena.id]);

  // En cada cuadro: va directo al DOM para no volver a dibujar la página 60 veces por segundo.
  const alAvanzar = useCallback((avance: number) => {
    if (relleno.current) relleno.current.style.transform = `scaleX(${avance})`;
  }, []);

  const verDeNuevo = () => {
    irA(0);
    setCorriendo(true);
  };

  const abrirPanel = (cual: 'ayuda' | 'diferencias') => (e: React.MouseEvent<HTMLButtonElement>) => {
    abridor.current = e.currentTarget;
    setPanel(cual);
  };
  // Overlay no devuelve el foco al cerrarse.
  const cerrarPanel = () => {
    setPanel(null);
    abridor.current?.focus();
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > SWIPE_THRESHOLD) irA(abierta + (delta < 0 ? 1 : -1));
  };

  return (
    <div className="mx-auto h-[calc(100dvh-var(--alto-header,3.5rem)-var(--alto-barra-inferior,4rem)-1.5rem)] min-h-[28rem] max-w-6xl pb-2 lg:h-[calc(100dvh-var(--alto-header,4rem)-3rem)] lg:pb-0">
      <div className="flex h-full flex-col gap-2 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_minmax(0,1fr)_auto_auto] lg:gap-x-5 lg:gap-y-3">
        <header className="flex shrink-0 items-center justify-between gap-2 lg:col-span-2">
          <h1 className="text-lg font-black leading-tight tracking-tight text-slate-900 sm:text-2xl">
            Cómo se juega<span className="sr-only sm:not-sr-only"> al dodgeball</span>
          </h1>
          {/* El formato manda en toda la página: cambia el reparto de pelotas, las líneas y los puntos. */}
          <div role="group" aria-label="Modalidad" className="flex shrink-0 rounded-xl border border-slate-200 bg-white">
            {FORMATOS.map((f) => (
              <button
                key={f.valor}
                type="button"
                onClick={() => {
                  setFormato(f.valor);
                  setTerminado(false);
                  setDecision(null);
                  setPreguntando(false);
                }}
                aria-pressed={formato === f.valor}
                className={`min-h-11 rounded-xl px-4 text-sm font-bold ${formato === f.valor ? f.activo : 'text-slate-600'}`}
              >
                {f.nombre}
              </button>
            ))}
          </div>
        </header>

        <div
          className="relative min-h-0 flex-1 touch-pan-y overflow-hidden rounded-2xl border border-slate-200 bg-white lg:row-start-2"
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0].clientX;
          }}
          onTouchEnd={onTouchEnd}
        >
          <Court3DScene
            mode={escena.id}
            formato={formato}
            corriendo={corriendo && !terminado && !preguntando && panel === null}
            reinicio={reinicio}
            decision={decision}
            onPregunta={preguntar}
            camaraQuieta={menosMovimiento}
            onNota={setNota}
            onAvance={alAvanzar}
            onFin={alTerminar}
          />
          <p className="sr-only" aria-live="polite">
            {preguntando ? 'Te tiran y no tenés otra pelota en la mano. Elegí qué hacer.' : ''}
          </p>
          {preguntando && (
            <div role="group" aria-label="¿Qué hacés?" className="absolute inset-x-2 bottom-2 z-10 mx-auto grid max-w-md grid-cols-3 gap-2">
              {OPCIONES.map((o) => (
                <button
                  key={o.valor}
                  type="button"
                  onClick={() => decidir(o.valor)}
                  className="min-h-12 rounded-xl bg-brand-600 px-1 text-sm font-bold text-white shadow-lg active:bg-brand-700"
                >
                  {o.nombre}
                </button>
              ))}
            </div>
          )}
          {terminado && <CierreReglas onRepetir={verDeNuevo} />}
        </div>

        <nav aria-label="Jugadas" className="flex shrink-0 gap-1 lg:col-span-2 lg:row-start-3">
          {escenasExplicadas.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => irA(i)}
              aria-label={item.titulo}
              title={item.titulo}
              aria-current={abierta === i ? 'step' : undefined}
              className="flex h-11 min-w-0 flex-1 flex-col items-center justify-center gap-1"
            >
              <span className={`text-base leading-none ${abierta === i ? '' : 'opacity-60'}`} aria-hidden="true">
                {item.emoji}
              </span>
              <span className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                <span
                  ref={abierta === i ? relleno : undefined}
                  key={abierta === i ? 'actual' : 'otra'}
                  className="absolute inset-0 origin-left bg-brand-600"
                  style={{ transform: `scaleX(${i < abierta ? 1 : 0})` }}
                />
              </span>
            </button>
          ))}
        </nav>

        <section className="relative shrink-0 lg:col-start-2 lg:row-start-2 lg:flex lg:flex-col lg:justify-center lg:gap-4" aria-label="Explicación">
          <h2 className="text-sm font-bold text-slate-900 lg:text-2xl lg:font-black" aria-live="polite">
            <span aria-hidden="true">{escena.emoji}</span> {escena.titulo}
          </h2>
          {/* Alto fijo de tres renglones: la cancha no cambia de tamaño con cada nota. */}
          <p className="h-[3.75rem] pr-14 text-sm font-medium leading-5 text-slate-700 lg:h-28 lg:pr-0 lg:text-lg lg:leading-7">{nota}</p>
          <button type="button" onClick={abrirPanel('ayuda')} aria-label="Ayuda" className={`${BOTON_SUAVE} absolute right-0 top-0`}>
            <QuestionMarkCircleIcon className="h-6 w-6" />
          </button>
          <div className="hidden space-y-4 border-t border-slate-200 pt-4 lg:block">
            {/* El resumen de la atajada es la respuesta: aparece recién cuando eligió. */}
            <p className={`text-sm leading-relaxed text-slate-600 ${escena.id === 'catch' && decision === null ? 'invisible' : ''}`}>{escena.resumen}</p>
            <Referencias />
          </div>
        </section>

        {/* A la derecha queda libre el lugar del botón flotante de comentarios. */}
        <div className="flex shrink-0 items-center gap-2 pr-14 lg:col-span-2 xl:pr-0">
          <button type="button" onClick={() => irA(abierta - 1)} disabled={abierta === 0} aria-label="Jugada anterior" className={`${BOTON_SUAVE} disabled:opacity-40`}>
            <ChevronLeftIcon className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => (terminado ? verDeNuevo() : setCorriendo((v) => !v))}
            aria-label={corriendo && !terminado ? 'Pausar la animación' : 'Reproducir la animación'}
            className={`${BOTON} bg-brand-600 text-white active:bg-brand-700`}
          >
            {corriendo && !terminado ? <PauseIcon className="h-5 w-5" /> : <PlayIcon className="h-5 w-5" />}
          </button>
          <button type="button" onClick={() => irA(abierta + 1)} disabled={abierta === ULTIMA} aria-label="Jugada siguiente" className={`${BOTON_SUAVE} disabled:opacity-40`}>
            <ChevronRightIcon className="h-5 w-5" />
          </button>
          <span className="flex-1" />
          <button type="button" onClick={abrirPanel('diferencias')} className="min-h-11 whitespace-nowrap px-1 text-xs font-bold text-brand-700 sm:text-sm">
            Cloth vs. Foam
          </button>
        </div>
      </div>

      <PanelAyuda abierto={panel === 'ayuda'} onCerrar={cerrarPanel} />
      <PanelDiferencias abierto={panel === 'diferencias'} onCerrar={cerrarPanel} formato={formato} />
    </div>
  );
};

export default ComoSeJuegaPage;
