# ADR 0007 — Permisos: `roles.permissions[]` + `has_permission()` en PostgreSQL

Fecha: 2026-11-15 · Estado: aceptado

## Contexto

Seis roles, ~15 permisos. Hay que aplicar permisos tanto en la UI (mostrar
acciones) como en la base de datos (RLS). Opciones: tabla
`role_permissions` normalizada, o array de permisos en `roles`.

## Decisión

- `roles.permissions text[]` con nombres `dominio.acción`
  (`inventory.adjust`, `orders.cancel`…), sembrados en la migración 0002.
- La función `has_permission(required_permission text)` (`SECURITY DEFINER`,
  `search_path` fijado) resuelve perfil + rol del usuario actual y es **la
  única fuente** para las políticas RLS.
- La app replica la decisión llamando a la misma función vía RPC, o leyendo
  `permissions` del layout para la UI.

## Motivos

- Con 6 roles, un `@>` sobre un array es una consulta; la tabla puente añade
  un join y filas de mantenimiento para cero flexibilidad adicional.
- `SECURITY DEFINER` con `search_path` fijo evita la recursión infinita de
  RLS (una política sobre `profiles` que consulta `profiles`).
- Los nombres `<dominio>.<acción>` permiten agrupar en la UI
  (`permissions.filter(p => p.startsWith('orders.'))`).

## Consecuencias

- Renombrar un permiso es una migración (UPDATE de arrays + código).
- No hay permisos por usuario: si un caso lo exige, se crea un rol nuevo.
