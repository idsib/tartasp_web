# ADR 0001 — SvelteKit 3 con service worker nativo (sin Vite PWA)

Fecha: 2026-11-15 · Estado: aceptado

## Contexto

Necesitamos una PWA instalable que funcione sin conexión en la cocina y el
almacén. El ecosistema ofrece dos caminos: el plugin `@vite-pwa/sveltekit` o
el service worker nativo que SvelteKit genera a partir de
`src/service-worker/index.ts`.

## Decisión

Usamos el **service worker nativo de SvelteKit 3**. No añadimos
`@vite-pwa/sveltekit`.

## Motivos

- Una dependencia menos en el pipeline de build; el SW ya se integra con el
  manifiesto de build (`$app/manifest`) y el versionado de despliegues
  (`$app/env`).
- Las precache queremos exactas y pequeñas (el shell de la app). El caché de
  **datos** no va en el SW sino en Dexie (ver ADR 0003), así que el valor del
  plugin (estrategias Workbox por ruta) aportaría poco.
- Kit 3 inyecta el registro automáticamente en el HTML SSR; desactivarlo o
  ajustarlo es una opción declarativa del plugin (`serviceWorker.register`).

## Consecuencias

- Las estrategias de caché se escriben a mano (~100 líneas, legibles).
- En desarrollo no se genera el SW; el offline se verifica con
  `npm run build && npm run preview` (los tests E2E lo hacen).
- Para debug del SW: DevTools → Application → Service Workers.
