# ADR 0008 — Alias `#lib/*` y configuración en `vite.config.ts` (convenciones Kit 3)

Fecha: 2026-11-15 · Estado: aceptado

## Contexto

SvelteKit 3 cambió varias convenciones respecto a Kit 2: la configuración
vive en `vite.config.ts` dentro del plugin `sveltekit()` (ya no hay
`svelte.config.js`), y el alias estándar es el subpath import `#lib/*`
declarado en `package.json` (heredero de `$lib`).

## Decisión

- Importar módulos internos como `#lib/...` (p. ej.
  `#lib/core/money.js`), declarado en `package.json > imports`.
- Toda la configuración de Kit en `vite.config.ts`; no existe
  `svelte.config.js`.
- Variables de entorno con `src/env.ts` + `defineEnvVars`, leyéndose después
  desde `$app/env/public` y `$app/env/private`.
- Parámetros de ruta con `src/params.ts` + `defineParams` (matchers
  `uuid`, `isodate`, `slug`).

## Motivos

- Seguir las convenciones de la versión usada evita traducciones constantes
  desde tutoriales antiguos.
- `#lib/*` funciona en el bundle, en `svelte-check` y en Vitest (mismo
  resolutor Vite), sin plugins adicionales.

## Consecuencias

- Los **assets** que no están dentro de `src/lib` (p. ej. `src/app.css`) no
  son alcanzables con `#lib/*`: se importan por ruta relativa
  (`import '../app.css'` en el layout raíz). Es la única excepción aceptada.
- La documentación comunitaria puede referirse a `$lib` y `svelte.config.js`;
  aquí los equivalentes son `#lib` y `vite.config.ts`.
