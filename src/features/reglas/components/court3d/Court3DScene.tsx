import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  CapsuleGeometry,
  CircleGeometry,
  RingGeometry,
  SphereGeometry,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  type OrthographicCamera,
} from 'three';
import {
  ANCHO,
  DECIDE,
  FORMATOS,
  GROSOR_LINEA,
  LARGO,
  MEDIO_ANCHO,
  MEDIO_LARGO,
  Z_COLA,
  Z_SHAGGERS,
  duracionDe,
  type CourtMode,
  type Decision,
  type Formato,
} from './constants';
import { calcularFrame, MAX_JUGADORES, MAX_PELOTAS, type Cartel, type Foco, type JugadorFrame } from './escenas';
import { ALTO_HOMBRO, ANCHO_HOMBRO, ESCALA, LARGO_BRAZO, RADIO_PELOTA, anguloTiro } from './postura';
import { velocidadEn } from './ritmo';

// Metros de mundo que tienen que entrar, ya proyectados en pantalla. Con lugar a lo ancho la
// cancha va apaisada; en un espacio alto (celular) se gira y se ve hasta un 50% más grande.
const VISTA = {
  apaisada: { ancho: 22.4, alto: 12.8 },
  vertical: { ancho: 15, alto: 17.8 },
};

const esVertical = (ancho: number, alto: number) =>
  Math.min(ancho / VISTA.vertical.ancho, alto / VISTA.vertical.alto) >
  Math.min(ancho / VISTA.apaisada.ancho, alto / VISTA.apaisada.alto);

const useVertical = () => useThree(({ size }) => esVertical(size.width, size.height));

/**
 * Cámara ortográfica arriba y algo adelante: se ve la cancha de una, con la inclinación justa
 * para distinguir brazos y piernas. El encuadre lo dicta cada escena.
 */
const encuadrar = (camara: OrthographicCamera, ancho: number, alto: number, foco: Foco) => {
  const vertical = esVertical(ancho, alto);
  const vista = vertical ? VISTA.vertical : VISTA.apaisada;
  camara.position.set(foco.x + (vertical ? 12 : 0), 15.5, foco.z + (vertical ? 0 : 12));
  camara.up.set(0, 1, 0);
  camara.lookAt(foco.x, 0, foco.z);
  camara.zoom = Math.min(ancho / vista.ancho, alto / vista.alto) * foco.zoom;
  camara.updateProjectionMatrix();
};

const COLORES = {
  rojo: '#dc2626',
  azul: '#2563eb',
  // Los shaggers llevan el color del equipo en una variante más clara: mismo bando, otro rol.
  shaggerRojo: '#f87171',
  shaggerAzul: '#60a5fa',
  eliminado: '#94a3b8',
  piel: '#f2c9a5',
  pelo: '#3f2d20',
  short: '#1e293b',
  halo: '#f59e0b',
  pelotaActiva: '#f97316',
  pelotaSinActivar: '#fcd34d',
  pelotaMuerta: '#94a3b8',
};

const colorCuerpo = (j: JugadorFrame) => {
  if (j.estado === 'eliminado') return COLORES.eliminado;
  if (j.estado === 'shagger') return j.equipo === 'rojo' ? COLORES.shaggerRojo : COLORES.shaggerAzul;
  return j.equipo === 'rojo' ? COLORES.rojo : COLORES.azul;
};

const colorMarca = (duenio: 'rojo' | 'azul' | 'libre') =>
  duenio === 'rojo' ? '#ef4444' : duenio === 'azul' ? '#3b82f6' : '#94a3b8';

const Linea: React.FC<{ x?: number; z?: number; largoX: number; largoZ: number; color?: string }> = ({
  x = 0,
  z = 0,
  largoX,
  largoZ,
  color = '#ffffff',
}) => (
  <mesh position={[x, 0.012, z]} rotation={[-Math.PI / 2, 0, 0]}>
    <planeGeometry args={[largoX, largoZ]} />
    <meshBasicMaterial color={color} />
  </mesh>
);

const Zona: React.FC<{
  x: number;
  z: number;
  largoX: number;
  largoZ: number;
  color: string;
  /** Orden de apilado entre zonas que se superponen: evita el z-fighting de dos planos coplanares. */
  capa?: number;
}> = ({ x, z, largoX, largoZ, color, capa = 0 }) => (
  <mesh position={[x, 0.006 + capa * 0.002, z]} rotation={[-Math.PI / 2, 0, 0]}>
    <planeGeometry args={[largoX, largoZ]} />
    <meshBasicMaterial color={color} />
  </mesh>
);

const Rotulo: React.FC<{ x: number; z: number; className: string; children: React.ReactNode }> = ({
  x,
  z,
  className,
  children,
}) => (
  <Html
    position={[x, 0, z]}
    center
    zIndexRange={[5, 0]}
    style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap', textAlign: 'center', lineHeight: 1.1 }}
  >
    <span className={className}>{children}</span>
  </Html>
);

// Memoizados: la nota cambia varias veces por vuelta y re-renderiza la página entera. Sin memo,
// eso volvería a montar los refs de todas las mallas en cada cambio de texto.
interface CanchaProps {
  formato: Formato;
  mostrarActivacion: boolean;
  rotularZonaNeutra: boolean;
  /** Los shaggers no están en todas las escenas, y en la suya los nombra el título. */
  rotularShaggers: boolean;
  rotularEquipos: boolean;
}

const Cancha: React.FC<CanchaProps> = React.memo(({ formato, mostrarActivacion, rotularZonaNeutra, rotularShaggers, rotularEquipos }) => {
  const spec = FORMATOS[formato];
  const vertical = useVertical();
  // De costado la cola arranca a 5 m del centro: en vertical el rótulo se corre para no pisarla.
  const xRotulo = vertical ? Math.min(spec.activacion, 4) : spec.activacion;
  const nombreCorto = spec.nombreLinea.replace('línea de ', '');
  return (
    <group>
      <Zona x={-MEDIO_LARGO / 2} z={0} largoX={MEDIO_LARGO} largoZ={ANCHO} color="#fbdada" />
      <Zona x={MEDIO_LARGO / 2} z={0} largoX={MEDIO_LARGO} largoZ={ANCHO} color="#d9e4fb" />

      {/* Zona neutra: solo Cloth. Se pinta encima de las dos mitades porque no pertenece a
          ninguna de las dos — es la franja en la que se puede entrar sin quedar out. */}
      {spec.zonaNeutra !== null && (
        <>
          <Zona x={0} z={0} largoX={spec.zonaNeutra * 2} largoZ={ANCHO} color="#eceff4" capa={1} />
          <Linea x={-spec.zonaNeutra} largoX={GROSOR_LINEA * 1.4} largoZ={ANCHO} color="#6366f1" />
          <Linea x={spec.zonaNeutra} largoX={GROSOR_LINEA * 1.4} largoZ={ANCHO} color="#6366f1" />
          {rotularZonaNeutra && (
            <Rotulo x={0} z={MEDIO_ANCHO + (vertical ? 1.5 : 0.6)} className="text-2xs font-bold text-indigo-700">
              {vertical ? <>zona<br />neutra</> : 'zona neutra'}
            </Rotulo>
          )}
        </>
      )}

      <Linea x={-MEDIO_LARGO} largoX={GROSOR_LINEA} largoZ={ANCHO} />
      <Linea x={MEDIO_LARGO} largoX={GROSOR_LINEA} largoZ={ANCHO} />
      <Linea z={-MEDIO_ANCHO} largoX={LARGO} largoZ={GROSOR_LINEA} />
      <Linea z={MEDIO_ANCHO} largoX={LARGO} largoZ={GROSOR_LINEA} />
      <Linea x={0} largoX={GROSOR_LINEA * 1.8} largoZ={ANCHO} color="#312e81" />

      {mostrarActivacion && (
        <>
          <Linea x={-spec.activacion} largoX={GROSOR_LINEA * 1.4} largoZ={ANCHO} color="#b91c1c" />
          <Linea x={spec.activacion} largoX={GROSOR_LINEA * 1.4} largoZ={ANCHO} color="#1d4ed8" />
          {/* Abajo, entre la línea lateral y las colas: arriba chocaban con los shaggers. */}
          <Rotulo x={-xRotulo} z={MEDIO_ANCHO + (vertical ? 1.5 : 0.5)} className="text-2xs font-bold text-red-700">
            {nombreCorto}
          </Rotulo>
          <Rotulo x={xRotulo} z={MEDIO_ANCHO + (vertical ? 1.5 : 0.5)} className="text-2xs font-bold text-blue-700">
            {nombreCorto}
          </Rotulo>
        </>
      )}

      {/* Cola de eliminados: una por equipo, las dos del mismo lado de la cancha (Rule 1.4.3). */}
      <Zona x={-7} z={Z_COLA} largoX={4} largoZ={1.2} color="#fecdd3" />
      <Zona x={7} z={Z_COLA} largoX={4} largoZ={1.2} color="#c7d8fb" />

      {rotularEquipos && (
        <>
          <Rotulo x={-9.8} z={Z_SHAGGERS} className="text-2xs font-black tracking-wide text-red-700">
            ROJO
          </Rotulo>
          <Rotulo x={9.8} z={Z_SHAGGERS} className="text-2xs font-black tracking-wide text-blue-700">
            AZUL
          </Rotulo>
        </>
      )}
      {/* Del lado del centro; ahí mismo va el nombre de la línea cuando la escena la muestra. */}
      {!mostrarActivacion && [-1, 1].map((lado) => (
        <Rotulo
          key={lado}
          x={lado * (vertical ? 4.4 : 4)}
          z={Z_COLA}
          className="text-2xs font-bold text-slate-600"
        >
          cola
        </Rotulo>
      ))}
      {rotularShaggers && (
        <Rotulo x={0} z={Z_SHAGGERS} className="text-2xs font-bold text-slate-600">
          shaggers
        </Rotulo>
      )}
    </group>
  );
});
Cancha.displayName = 'Cancha';

interface SlotJugador {
  grupo: Group | null;
  torso: Group | null;
  cuerpo: MeshStandardMaterial | null;
  brazoTiro: Group | null;
  brazoOtro: Group | null;
  piernaA: Group | null;
  piernaB: Group | null;
  halo: Mesh | null;
  /** Lo que hace falta recordar entre cuadros para que camine según lo que se movió. */
  xAntes: number;
  zAntes: number;
  paso: number;
  marcha: number;
  rumbo: number | null;
}

interface SlotPelota {
  grupo: Group | null;
  esfera: Mesh | null;
  material: MeshStandardMaterial | null;
  sombra: Mesh | null;
  marca: MeshBasicMaterial | null;
}

const ESTELA = 6;
const MAX_EFECTOS = 2;
const COLOR_EFECTO = { golpe: '#ef4444', atajada: '#10b981', bloqueo: '#6366f1' };
const TONO_CARTEL: Record<Cartel['tono'], string> = { malo: '#b91c1c', bueno: '#047857', neutro: '#334155' };

const crearSlot = (): SlotJugador => ({
  grupo: null,
  torso: null,
  cuerpo: null,
  brazoTiro: null,
  brazoOtro: null,
  piernaA: null,
  piernaB: null,
  halo: null,
  xAntes: 0,
  zAntes: 0,
  paso: 0,
  marcha: 0,
  rumbo: null,
});

/** Diferencia más corta entre dos ángulos, para no girar por el lado largo. */
const giro = (de: number, a: number) => Math.atan2(Math.sin(a - de), Math.cos(a - de));

interface ActoresProps {
  mode: CourtMode;
  formato: Formato;
  corriendo: boolean;
  reinicio: number;
  /** Respuesta elegida en la atajada. Con null la animación se frena en DECIDE y pregunta. */
  decision: Decision | null;
  onPregunta: () => void;
  /** Sin movimiento de cámara: para quien pidió menos animación en su sistema. */
  camaraQuieta: boolean;
  onNota: (nota: string) => void;
  /** Avance de la escena, 0..1, en cada cuadro. No debe provocar un render. */
  onAvance: (avance: number) => void;
  onFin: () => void;
  refMarcador: React.RefObject<HTMLDivElement>;
  refVelo: React.RefObject<HTMLDivElement>;
}

const Actores: React.FC<ActoresProps> = React.memo(
  ({ mode, formato, corriendo, reinicio, decision, onPregunta, camaraQuieta, onNota, onAvance, onFin, refMarcador, refVelo }) => {
    const jugadores = useRef<SlotJugador[]>(Array.from({ length: MAX_JUGADORES }, crearSlot));
    const pelotas = useRef<SlotPelota[]>(
      Array.from({ length: MAX_PELOTAS }, () => ({ grupo: null, esfera: null, material: null, sombra: null, marca: null }))
    );
    const estela = useRef<(Mesh | null)[]>(Array.from({ length: ESTELA * 2 }, () => null));
    const efectos = useRef<(Mesh | null)[]>(Array.from({ length: MAX_EFECTOS }, () => null));
    const cartelGrupo = useRef<Group>(null);
    const cartelTexto = useRef<HTMLSpanElement>(null);
    const reloj = useRef(0);
    const ultimaNota = useRef('');
    const salto = useRef(true);
    const terminada = useRef(false);
    const pregunto = useRef(false);
    const invalidate = useThree((e) => e.invalidate);

    // Una sola copia de cada forma para los 18 muñecos.
    const formas = useMemo(
      () => ({
        torso: new CapsuleGeometry(0.25, 0.3, 6, 14),
        cadera: new SphereGeometry(0.235, 14, 10),
        cabeza: new SphereGeometry(0.2, 18, 14),
        pelo: new SphereGeometry(0.215, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
        brazo: new CapsuleGeometry(0.075, LARGO_BRAZO - 0.15, 4, 8),
        mano: new SphereGeometry(0.1, 10, 8),
        pierna: new CapsuleGeometry(0.1, 0.3, 4, 8),
        pelota: new SphereGeometry(RADIO_PELOTA, 18, 14),
        sombra: new CircleGeometry(0.4, 20),
        halo: new RingGeometry(0.5, 0.64, 32),
        onda: new RingGeometry(0.8, 1, 36),
      }),
      []
    );
    useEffect(() => () => Object.values(formas).forEach((f) => f.dispose()), [formas]);

    useEffect(() => {
      reloj.current = 0;
      ultimaNota.current = '';
      salto.current = true;
      terminada.current = false;
      pregunto.current = false;
      invalidate();
    }, [mode, formato, reinicio, invalidate]);

    useEffect(() => {
      invalidate();
    }, [corriendo, decision, camaraQuieta, invalidate]);

    useFrame(({ camera, size }, deltaReal) => {
      // Al volver de otra pestaña el delta puede ser de minutos: no saltear la jugada entera.
      const delta = Math.min(deltaReal, 0.1);
      const duracion = duracionDe(mode, formato, decision);
      const espera = mode === 'catch' && decision === null;
      const antes = reloj.current;
      if (corriendo && !terminada.current) {
        reloj.current = Math.min(
          espera ? DECIDE : duracion - 0.001,
          antes + delta * velocidadEn(mode, formato, antes, decision)
        );
      }
      const t = reloj.current;
      const frame = calcularFrame(mode, t, formato, decision);

      encuadrar(
        camera as OrthographicCamera,
        size.width,
        size.height,
        camaraQuieta ? { x: 0, z: 0, zoom: 1 } : frame.foco
      );

      jugadores.current.forEach((slot, i) => {
        if (!slot.grupo) return;
        const j = frame.jugadores[i];
        slot.grupo.visible = !!j;
        if (!j) return;

        const dx = j.x - slot.xAntes;
        const dz = j.z - slot.zAntes;
        const distancia = Math.hypot(dx, dz);
        slot.xAntes = j.x;
        slot.zAntes = j.z;
        // Un cambio de escena mueve a todos de golpe: eso no es correr.
        const camina = !salto.current && distancia < 1.2;
        const velocidad = camina && delta > 0 && corriendo ? distancia / delta : 0;
        slot.paso += camina ? distancia * 3.4 : 0;
        slot.marcha += (Math.min(1, velocidad / 2.5) - slot.marcha) * Math.min(1, delta * 12);

        // Los que están en juego no le dan la espalda al rival; los que se van miran por dónde van.
        const alFrente = j.mira === 1 ? Math.PI / 2 : -Math.PI / 2;
        const seVa = j.estado === 'eliminado' && velocidad > 0.4;
        const meta = j.rumbo ?? (seVa ? Math.atan2(dx, dz) : j.estado === 'eliminado' ? slot.rumbo ?? alFrente : alFrente);
        slot.rumbo =
          slot.rumbo === null || salto.current ? meta : slot.rumbo + giro(slot.rumbo, meta) * Math.min(1, delta * 10);

        slot.grupo.position.set(j.x, j.y, j.z);
        slot.grupo.rotation.y = slot.rumbo;
        const escala = ESCALA * (j.estado === 'vivo' ? 1 : 0.85) * (1 + j.pulso * 0.12);
        slot.grupo.scale.setScalar(escala);
        slot.cuerpo?.color.set(colorCuerpo(j));
        if (slot.halo) slot.halo.visible = !!j.destacado;

        const zancada = Math.sin(slot.paso) * 0.85 * slot.marcha;
        if (slot.piernaA) slot.piernaA.rotation.x = zancada;
        if (slot.piernaB) slot.piernaB.rotation.x = -zancada;

        const tirando = j.tiro !== undefined && j.tiro > 0 && j.tiro < 1;
        const adelante = (-j.manos * Math.PI) / 2;
        if (slot.brazoTiro) slot.brazoTiro.rotation.x = tirando ? anguloTiro(j.tiro as number) : adelante + zancada * 0.7 * (1 - j.manos);
        if (slot.brazoOtro) {
          // El otro brazo apunta al blanco mientras carga.
          slot.brazoOtro.rotation.x = tirando
            ? -Math.sin(Math.PI * (j.tiro as number)) * 1.3
            : adelante - zancada * 0.7 * (1 - j.manos);
        }
        // Se inclina al correr, acompaña el tiro y se va para atrás con el golpe.
        if (slot.torso) {
          const empuje = tirando ? Math.sin((j.tiro as number) * Math.PI * 2) * -0.25 : 0;
          slot.torso.rotation.x = 0.16 * slot.marcha + empuje - j.pulso * (j.estado === 'eliminado' ? 0.6 : 0.1);
          slot.torso.position.y = Math.abs(Math.cos(slot.paso)) * 0.05 * slot.marcha;
        }
      });
      salto.current = false;

      const volando: number[] = [];
      pelotas.current.forEach((slot, i) => {
        if (!slot.grupo) return;
        const p = frame.pelotas[i];
        slot.grupo.visible = !!p;
        if (!p) return;
        if (p.volando) volando.push(i);
        slot.grupo.position.set(p.x, 0, p.z);
        if (slot.esfera) slot.esfera.position.y = RADIO_PELOTA + p.y;
        slot.material?.color.set(
          p.muerta ? COLORES.pelotaMuerta : p.activada ? COLORES.pelotaActiva : COLORES.pelotaSinActivar
        );
        slot.sombra?.scale.setScalar(Math.max(0.55, 1 - p.y * 0.2));
        slot.marca?.color.set(colorMarca(p.duenio));
      });

      // La coreografía es una función del tiempo: la estela es la misma pelota un instante antes.
      estela.current.forEach((malla, n) => {
        if (!malla) return;
        const indice = volando[Math.floor(n / ESTELA)];
        const atras = (n % ESTELA) + 1;
        const previa =
          indice === undefined ? undefined : calcularFrame(mode, Math.max(0, t - atras * 0.035), formato, decision).pelotas[indice];
        malla.visible = !!previa?.volando;
        if (!previa?.volando) return;
        malla.position.set(previa.x, RADIO_PELOTA + previa.y, previa.z);
        malla.scale.setScalar(1 - atras * 0.11);
      });

      efectos.current.forEach((malla, i) => {
        if (!malla) return;
        const e = frame.efectos[i];
        malla.visible = !!e;
        if (!e) return;
        malla.position.set(e.x, e.y, e.z);
        malla.quaternion.copy(camera.quaternion);
        malla.scale.setScalar(0.4 + e.k * 1.3);
        const material = malla.material as MeshBasicMaterial;
        material.color.set(COLOR_EFECTO[e.tipo]);
        material.opacity = 1 - e.k;
      });

      if (cartelGrupo.current && cartelTexto.current) {
        const c = frame.cartel;
        if (c) cartelGrupo.current.position.set(c.x, c.y, c.z);
        cartelTexto.current.style.opacity = c ? '1' : '0';
        if (c && cartelTexto.current.textContent !== c.texto) cartelTexto.current.textContent = c.texto;
        if (c) cartelTexto.current.style.backgroundColor = TONO_CARTEL[c.tono];
      }
      if (refMarcador.current) {
        const m = frame.marcador;
        refMarcador.current.style.opacity = m ? '1' : '0';
        if (m) {
          const [rojo, tiempo, azul] = Array.from(refMarcador.current.children);
          rojo.textContent = `Rojo ${m.rojo}`;
          tiempo.textContent = m.reloj;
          azul.textContent = `${m.azul} Azul`;
        }
      }
      if (refVelo.current) refVelo.current.style.opacity = String(frame.fundido);

      onAvance(t / duracion);
      if (frame.nota !== ultimaNota.current) {
        ultimaNota.current = frame.nota;
        onNota(frame.nota);
      }
      if (espera && corriendo && !pregunto.current && t >= DECIDE) {
        pregunto.current = true;
        onPregunta();
      }
      if (corriendo && !terminada.current && t >= duracion - 0.01) {
        terminada.current = true;
        onFin();
      }
      // Antes que los rótulos de drei, que si no quedan un cuadro atrasados respecto de la cámara.
    }, -1);

    return (
      <group>
        {jugadores.current.map((slot, i) => (
          // eslint-disable-next-line react/no-array-index-key
          <group key={i} visible={false} ref={(el) => { slot.grupo = el; }}>
            <mesh geometry={formas.sombra} position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <meshBasicMaterial color="#0f172a" transparent opacity={0.16} depthWrite={false} />
            </mesh>
            <mesh geometry={formas.halo} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} ref={(el) => { slot.halo = el; }}>
              <meshBasicMaterial color={COLORES.halo} />
            </mesh>
            {[-0.13, 0.13].map((x) => (
              <group key={x} position={[x, 0.45, 0]} ref={(el) => { if (x < 0) slot.piernaA = el; else slot.piernaB = el; }}>
                <mesh geometry={formas.pierna} position={[0, -0.22, 0]}>
                  <meshStandardMaterial color={COLORES.piel} roughness={0.7} />
                </mesh>
              </group>
            ))}
            <group ref={(el) => { slot.torso = el; }}>
              <mesh geometry={formas.cadera} position={[0, 0.5, 0]}>
                <meshStandardMaterial color={COLORES.short} roughness={0.7} />
              </mesh>
              <mesh geometry={formas.torso} position={[0, 0.78, 0]}>
                <meshStandardMaterial roughness={0.6} ref={(el) => { slot.cuerpo = el; }} />
              </mesh>
              <mesh geometry={formas.cabeza} position={[0, 1.34, 0.02]}>
                <meshStandardMaterial color={COLORES.piel} roughness={0.7} />
              </mesh>
              <mesh geometry={formas.pelo} position={[0, 1.36, -0.02]} rotation={[-0.35, 0, 0]}>
                <meshStandardMaterial color={COLORES.pelo} roughness={0.8} />
              </mesh>
              {/* El brazo que tira es el derecho: mirando hacia +Z, queda del lado de -X. */}
              {[-1, 1].map((lado) => (
                <group
                  key={lado}
                  position={[lado * ANCHO_HOMBRO, ALTO_HOMBRO, 0]}
                  ref={(el) => { if (lado < 0) slot.brazoTiro = el; else slot.brazoOtro = el; }}
                >
                  <mesh geometry={formas.brazo} position={[0, -LARGO_BRAZO / 2, 0]}>
                    <meshStandardMaterial color={COLORES.piel} roughness={0.7} />
                  </mesh>
                  <mesh geometry={formas.mano} position={[0, -LARGO_BRAZO, 0]}>
                    <meshStandardMaterial color={COLORES.piel} roughness={0.7} />
                  </mesh>
                </group>
              ))}
            </group>
          </group>
        ))}

        {pelotas.current.map((slot, i) => (
          // eslint-disable-next-line react/no-array-index-key
          <group key={i} visible={false} ref={(el) => { slot.grupo = el; }}>
            <mesh geometry={formas.pelota} position={[0, RADIO_PELOTA, 0]} ref={(el) => { slot.esfera = el; }}>
              <meshStandardMaterial roughness={0.45} ref={(el) => { slot.material = el; }} />
            </mesh>
            {/* Marca en el piso: hace de sombra y dice de qué equipo es esa pelota */}
            <mesh
              geometry={formas.sombra}
              position={[0, 0.02, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              ref={(el) => { slot.sombra = el; }}
            >
              <meshBasicMaterial transparent opacity={0.45} depthWrite={false} ref={(el) => { slot.marca = el; }} />
            </mesh>
          </group>
        ))}

        {estela.current.map((_, n) => (
          // eslint-disable-next-line react/no-array-index-key
          <mesh key={n} geometry={formas.pelota} visible={false} ref={(el) => { estela.current[n] = el; }}>
            <meshBasicMaterial color={COLORES.pelotaActiva} transparent opacity={0.3 - (n % ESTELA) * 0.045} depthWrite={false} />
          </mesh>
        ))}

        {efectos.current.map((_, i) => (
          // eslint-disable-next-line react/no-array-index-key
          <mesh key={i} geometry={formas.onda} visible={false} renderOrder={5} ref={(el) => { efectos.current[i] = el; }}>
            <meshBasicMaterial transparent depthTest={false} />
          </mesh>
        ))}

        <group ref={cartelGrupo}>
          <Html center zIndexRange={[8, 6]} style={{ pointerEvents: 'none', userSelect: 'none', whiteSpace: 'nowrap' }}>
            <span
              ref={cartelTexto}
              style={{ opacity: 0 }}
              className="block rounded-full px-2 py-0.5 text-xs font-black tracking-wide text-white shadow-md transition-opacity duration-150"
            />
          </Html>
        </group>
      </group>
    );
  }
);
Actores.displayName = 'Actores';

export type Court3DSceneProps = Omit<ActoresProps, 'refMarcador' | 'refVelo'>;

/** Ocupa todo su contenedor, que tiene que traer ancho y alto definidos. */
export const Court3DScene: React.FC<Court3DSceneProps> = ({ mode, formato, corriendo, ...resto }) => {
  const refMarcador = useRef<HTMLDivElement>(null);
  const refVelo = useRef<HTMLDivElement>(null);
  return (
    // Decorativa para un lector de pantalla: lo que cuenta la animación está en la nota y el resumen.
    <div className="relative h-full w-full" aria-hidden="true">
      {/* Pausada no dibuja cuadros de más: en el celular eso es batería. `flat` deja los colores
          tal cual se escriben, sin el mapeo de tonos que los apagaba. */}
      <Canvas orthographic flat frameloop={corriendo ? 'always' : 'demand'} camera={{ zoom: 20, position: [0, 15.5, 12] }} dpr={[1, 2]}>
        <color attach="background" args={['#ffffff']} />
        <ambientLight intensity={1.9} />
        <directionalLight position={[5, 12, 9]} intensity={1.7} />
        <directionalLight position={[-6, 8, -4]} intensity={0.4} />
        {/* La línea de ataque/activación se muestra en las dos escenas que la nombran: la arrancada
            (donde activa la pelota) y los shaggers (que devuelven por detrás de ella). */}
        <Cancha
          formato={formato}
          mostrarActivacion={mode === 'apertura' || mode === 'shaggers'}
          rotularZonaNeutra={mode === 'linea' || mode === 'lanzamiento'}
          rotularShaggers={mode === 'posiciones' || mode === 'apertura'}
          rotularEquipos={mode !== 'gana'}
        />
        <Actores mode={mode} formato={formato} corriendo={corriendo} {...resto} refMarcador={refMarcador} refVelo={refVelo} />
      </Canvas>
      <div ref={refVelo} className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: 0 }} />
      <div
        ref={refMarcador}
        style={{ opacity: 0 }}
        className="pointer-events-none absolute left-1/2 top-1 flex -translate-x-1/2 items-center overflow-hidden whitespace-nowrap rounded-lg text-xs font-black text-white shadow-md"
      >
        <span className="bg-red-700 px-2 py-1" />
        <span className="bg-slate-900 px-2 py-1 tabular-nums" />
        <span className="bg-blue-700 px-2 py-1" />
      </div>
    </div>
  );
};

export default Court3DScene;
