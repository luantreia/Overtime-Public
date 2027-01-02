# Contexto: "Cómo se juega" (página y animaciones)

Este archivo es la referencia para cualquier cambio en la página `/como-se-juega`
(`pages/ComoSeJuegaPage.tsx`) y en su animación 3D (`components/court3d/`).
Se escribió a partir de `data/reglasSimplificadas.ts` y de los comentarios de `court3d/escenas.ts`,
que citan el reglamento WDBF 2026 (`data/reglamentoCloth.ts`, `data/reglamentoFoam.ts`).
Si algo acá contradice esos archivos, manda el reglamento y hay que corregir este archivo.

## Qué es la página

- Explica el dodgeball en **8 jugadas animadas** (escenas). Pasan solas; una barra de 8 tramos muestra el avance y permite saltar. También flechas y swipe.
- Un **toggle Cloth / Foam** cambia toda la página: pelotas, líneas, reparto y puntos.
- **Sin scroll de página**: la cancha es el bloque elástico. Debajo (al costado en escritorio), una **nota**
  sincronizada con la animación. En espacios altos la cancha se gira a vertical: las notas no pueden
  decir "arriba" o "abajo".
- Panel **Ayuda**: referencias de color, resumen de las 8 jugadas y reglamento.
- Panel **Cloth vs. Foam** con las diferencias.
- **La atajada es interactiva** (prototipo): en `DECIDE` (`court3d/constants.ts`) la animación se frena y pregunta
  atajar / esquivar / bloquear. Sin respuesta en 8 s sigue con la atajada (en pausa no corre el tiempo). Si no
  eligió atajar, ve su consecuencia y después la atajada. Hasta `DECIDE` las tres ramas son idénticas.
- Medición (`registrarEvento`): `reglas_jugada`, `reglas_decision`, `reglas_completado`, `reglas_clic_jugar`.
- Cierre sobre la cancha al terminar la jugada 8: "Quiero jugar" (`/quiero-jugar`, gente nueva) y link al reglamento completo (`/reglamento`).
- Respeta `prefers-reduced-motion` (arranca pausada y sin movimiento de cámara). Tiene que seguir siendo accesible (a11y del estándar Overtime).
- Título SEO: "Cómo se juega al dodgeball: reglas básicas".

## Las 8 escenas (id · titular · qué se muestra)

1. **posiciones** (🧍) — 6 por equipo en la línea de fondo, shaggers arriba, cola abajo, pelotas en el centro.
2. **apertura** (🏁) — arrancada al silbato. Cada equipo va por sus pelotas. Las pelotas se activan al cruzar la línea de activación.
3. **lanzamiento** (🔥) — tiro directo sin picar: el alcanzado queda eliminado y va a la cola. En Cloth el tirador entra a la zona neutra.
4. **catch** (🙌) — atajada en el aire antes de que toque el piso: elimina al que tiró y vuelve el primero de tu cola, por la línea de fondo (nunca por el costado).
5. **bloqueo** (🛡️) — con otra pelota en la mano se frena el tiro; la pelota bloqueada sigue viva hasta tocar el piso.
6. **linea** (🚫) — salirse de la cancha elimina. Foam: la línea del medio es el límite. Cloth: zona neutra; cruzar al rival sólo con la jugada de sacrificio.
7. **shaggers** (🧺) — hasta 3 por equipo juntan pelotas de afuera, nunca cruzan la línea del medio, devuelven detrás de su propia línea de ataque.
8. **gana** (🏆) — se gana eliminando a los 6 del rival, o (sólo Cloth) al completarse los 3 minutos con más jugadores en cancha; igual cantidad = empate.

## Reglas por formato (fuente de verdad para la página)

| Aspecto | Cloth | Foam |
|---|---|---|
| Pelotas | 5 infladas, recubiertas de tela (cámara de butilo + 2–4 mm de espuma) | 6 de goma espuma recubiertas de PU |
| Reparto en la arrancada | 2 propias por equipo + 1 del medio disputada por ambos | 3 propias por equipo, ninguna disputada |
| Activación de la pelota | Línea de ataque, a 5.5 m del centro | Línea de activación, a 3 m del centro |
| Zona neutra | Franja de 4 m (2 m a cada lado). Se puede entrar; elimina tocar la línea de zona neutra del rival | No existe. Pisar la línea del medio elimina |
| Cruzar al otro lado | Sólo con la "jugada de sacrificio": cruzás por el aire, tirás; si pegás volvés a la zona neutra, si errás quedás out. Uno por equipo a la vez | Nunca |
| Fin de set por tiempo | Termina al completarse los 3 minutos (o antes, si un equipo queda con todos out). Gana el que tenga más jugadores en cancha; igual = empate | No se gana por tiempo: "No-Blocking" y sigue hasta que un equipo quede sin nadie |
| Evitar acaparar pelotas | "Advantage": más de 5 s con la mayoría de las pelotas, el árbitro obliga a tirar ("play n balls") | "Burden": 10 s para un intento válido de tiro, o pasan al rival las que el equipo tenga en su poder (15.4.2) |
| Puntos por set | 2 por ganar, 1 si empatan (puede haber empate) | 1 por ganar (no hay empate) |
| Final del tiempo | Si quedan menos de 2 min de partido, el set final dura 90 s | Si el set no se define, pasa a "No-Blocking" (sin bloqueos con otra pelota) |

Números de referencia que usa el código: Cloth línea de activación 5.5 m; Foam 3 m; set de 3 minutos (ver escena gana); shaggers hasta 3 por equipo.

## Reglas generales (valen en los dos formatos)

- Equipos de 6 en cancha. Eliminado = va a la cola de su equipo.
- Un eliminado vuelve a entrar cuando su equipo **atrapa una pelota en el aire** (antes de que toque el piso): el que tiró queda eliminado y entra el primero de la cola.
- Contacto válido: la pelota que pega directo al cuerpo **o a la ropa o al pelo** cuenta. Un tiro que pica antes no elimina.
- Pelota sin activar: no elimina. En Cloth se puede atajar (13.11.1); en Foam **no** (13.1.2).
- Pelota muerta (ya no puede eliminar): se ve apagada. Por ejemplo, la que ya eliminó.
- Salirse de la cancha por el costado elimina (también en la jugada de la línea).
- Shaggers: no pueden pisar una línea ni tocar una pelota viva dentro de la cancha.
- Cloth: el set termina cuando un equipo queda con todos sus jugadores out, o cuando se cumplen los 3 minutos del set. Si termina por tiempo, gana el que tenga más jugadores en cancha; con la misma cantidad, empate.
- Foam: el set termina sólo cuando un equipo se queda sin jugadores en cancha. No hay fin por tiempo.

## Decisiones de diseño de la página (no romper sin motivo)

- La **explicación la lleva la animación**, no el texto. El texto de cada escena es corto (titular) y las notas paso a paso viven en `court3d/escenas.ts`.
- La coreografía es una **función pura** `(tiempo, formato) → frame`. Para corregir una jugada se edita `escenas.ts`, no three.js.
- Las medidas de los shaggers son relativas a la línea de activación del formato, para que se vean igual en Cloth y en Foam.
- Cada escena tiene una nota por tramo de tiempo; si cambiás la duración de un tramo, revisá los umbrales de `nota`.
- `court3d/ritmo.ts` pasa más lento los tramos cuya nota no llega a leerse: notas cortas, o la acción se ve en cámara lenta.
- `court3d/postura.ts` tiene el gesto de tiro; lo comparten el dibujo del brazo y la posición de la pelota.
- `court3d/escenas.test.ts` fija las reglas que muestra la animación: correrlo al tocar una escena.
- El color de los equipos es rojo y azul (no cambiar: lo usa la leyenda).
- Los elementos interactivos son táctiles (44 px mínimo) y el swipe usa umbral de 40 px.

## Cómo editar esta página (checklist)

1. Si cambia una regla: primero `data/reglamento*.ts` y después `reglasSimplificadas.ts`, después la escena afectada.
2. Si cambia el texto corto: `reglasSimplificadas.ts` (`escenasExplicadas` / `diferenciasFormato`).
3. Si cambia la coreografía: `court3d/escenas.ts`, con cuidado de que las notas sigan sincronizadas con los tiempos.
4. Revisar las dos modalidades: cualquier cambio tiene que verse bien en Cloth **y** en Foam.
5. Revisar a11y (teclado, labels de los botones, contraste) y el modo reduced-motion.
6. No copiar texto del reglamento completo a la página: la página es un resumen; el detalle queda en `/reglamento`.

## Pendientes conocidos

- Hay dos fuentes de texto del reglamento (`reglamentoCloth.ts` y `reglamentoFoam.ts`) y una versión simplificada; si se toca una regla, actualizar las tres.
