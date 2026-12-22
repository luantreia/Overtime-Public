# Expediente: franja vacía entre el contenido y la barra inferior (móvil)

- **Fecha:** 2026-12-22
- **App:** Overtime-Public
- **Pantallas afectadas:** `/` (inicio) y `/partidos`. Aplica a cualquier pantalla de "una sola vista, sin scroll".
- **Estado:** resuelto

## Síntoma
En móvil quedaba una franja en blanco entre el final del contenido y la barra de navegación inferior. Se reportó dos veces: primero en `/` y después en `/partidos`.

## Causa raíz
El `<main>` (`src/App.tsx`) reservaba un espacio fijo abajo con `pb-24` (96px) para que la barra inferior no tapara el contenido. Pero la barra (`src/app/layout/Navbar.tsx`) mide ~60px más el área segura del teléfono. Los ~36px de diferencia quedaban vacíos.

Además, cada pantalla de "una sola vista" calculaba su alto con números estimados a mano (`100dvh - 9.5rem`, `-mb-24`, `44 + 96`). Cada estimación podía fallar por su cuenta, y la primera corrección (en `/`) fue un parche local, así que el problema reapareció en la siguiente pantalla.

## Solución
1. `Navbar.tsx` mide en vivo la altura real del header y de la barra inferior (ResizeObserver) y las publica como variables CSS en `<html>`:
   - `--alto-header`
   - `--alto-barra-inferior` (vale `0px` en escritorio, donde la barra está oculta)
2. El `<main>` reserva exactamente lo que mide la barra: `pb-[var(--alto-barra-inferior,4rem)]`.
3. Las pantallas de una sola vista calculan su alto con esas variables:
   - `/`: `h-[calc(100dvh-var(--alto-header)-var(--alto-barra-inferior))]`. Saqué el parche `-mb-24`.
   - `/partidos`: lee el `padding-bottom` real del `<main>` en lugar de suponer 96px.

## Regla para que no vuelva a pasar
- **Nunca** escribir a mano la altura del header ni de la barra inferior (`pb-24`, `9.5rem`, `4.25rem`, `96`, etc.).
- Para una pantalla sin scroll usar `100dvh - var(--alto-header) - var(--alto-barra-inferior)`, o leer el padding real del `<main>` desde JS.
- No compensar el padding del `<main>` con márgenes negativos (`-mb-*`) en una página: si el espacio reservado está mal, se corrige en la fuente.
- Si cambia el diseño del header o de la barra inferior, no hay nada que actualizar: las variables se recalculan solas.

## Pendiente
- Las otras 5 apps pueden tener el mismo patrón (`pb-24` fijo con barra inferior). Revisar si adoptan pantallas de una sola vista.
