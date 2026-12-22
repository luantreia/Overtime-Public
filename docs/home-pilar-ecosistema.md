# Pilar 4 de la home: cómo funciona el ecosistema

Pendiente. La home (`src/features/dashboard/pages/LandingPage.tsx`) hoy muestra 3 pilares:
League of Dodgeball (ranking), Competencias y Overtime TV. Este es el cuarto, para sumar cuando esté listo.

## Objetivo
Guía de iniciación por rol: qué puede hacer cada uno en Overtime y por dónde empezar.

## Roles a cubrir (borrador)
- **Fan / espectador**: mirar partidos (TV), seguir equipos, ranking.
- **Jugador**: crear o reclamar su perfil, ver estadísticas, sumarse a un equipo, La Plaza.
- **DT / capitán**: crear equipo (app Manager/DT), plantel, entrenamientos, inscripciones.
- **Organizador**: pedir organización desde el perfil, aprobación, armar torneo en el panel de organizaciones.
- **Planillero / árbitro**: cargar partidos y estadísticas (app Partido).

## Material existente para reutilizar
- `src/features/dashboard/components/Sumate.tsx`: tarjetas jugar / dirigir / organizar (hoy fuera de la home).
- `/como-se-juega` y `/reglamento`.

## Ideas abiertas
- ¿Página propia (`/empezar`) con un selector de rol, o tarjeta en la home que abra esa página?
- Paso a paso con checklist por rol y links directos a cada app.
- Medir: clicks por rol → activación (perfil reclamado, equipo creado, organización pedida).
