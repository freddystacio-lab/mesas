# 02 · auth-roles-locales

**Ejecutor:** `codex-xhigh` (núcleo de seguridad) → `free` (pantallas con contrato revisado).
**Motivo:** sesiones, roles y separación entre locales requieren revisión crítica; las pantallas pueden consumir ese núcleo sin decidir permisos.
**Separación previa al lanzamiento:** el coordinador debe fijar interfaces y archivos exclusivos de cada fase; nunca dos trabajadores simultáneos en esta tarjeta.

**Fase:** paralela O1 · **Dueño:** subagente · **Agente:** general (+ **explore** en la fase 1)
**Rama sugerida:** `feat/t02-auth` · **Worktree:** `~/projects/mesas-wt/02-auth`
**SHA base:** `main` tras T01 (el integrador lo indica al asignar)
**Depende de:** 01 · **Puerto asignado:** 5182

## Objetivo

Login con email y contraseña, roles por local y aislamiento multi-tenant. Es la base de seguridad
de todo lo demás: las tareas 04–08 asumen que `requireAuth` y el chequeo de rol ya existen.

## Fase 1 (investigación, ~30 min, agente `explore` o el mismo agente en modo lectura)

Confirmar, leyendo `node_modules/void/skills/void/docs/`, sin escribir código:

1. Cómo se activa y se usa la auth de Void (`void/auth`, `void/client`, `requireAuth`,
   `getSession`) y cómo se declara `auth.providers` en `void.json`.
2. Qué campos exactos expone `AuthUser` (id, email, name…) y cómo se relaciona con una tabla
   propia `staff`.
3. Si el plugin de roles/permisos de Better Auth está disponible en esta integración. **Supuesto
   por defecto: NO lo está** → los roles viven en la tabla `staff` (del plan). Si resultara que sí,
   **no cambies el diseño**: repórtalo en el informe y sigue con `staff`.
4. Cómo se crea la sesión y cómo se cierra, y cómo se invalida al cambiar de local.

## Fase 2 (implementación)

1. **Auth email/contraseña** con Better Auth vía `void/auth`/`void/client`; sin redes sociales.
2. `shared/rbac.ts` (**dueño único de este archivo**): roles `mesero | caja | admin`, matriz de
   permisos del plan (sección "Permisos por rol") y helpers tipo `requireRole(c, 'caja')` /
   `can(user, action)`. Roles **por local**: el helper recibe el `venue_id` activo y lo contrasta
   contra `staff`; nunca confíes en el `venue_id` que mande el cliente.
3. **Selección de local**: si el usuario tiene un solo `staff` → entra directo; si tiene varios →
   pantalla de elección. El `venue_id` activo se guarda en cookie firmada (no en `localStorage`
   como única fuente) y **se revalida en servidor** en cada petición.
4. Endpoints de sesión: login, logout, sesión actual (usuario + local activo + rol).
5. CRUD de personal (solo `admin`): listar, crear (invita/crea usuario con rol y local),
   cambiar rol, desactivar. Nunca mostrar hashes ni contraseñas.
6. Middleware de sesión y rol aplicado a las rutas de la API (no solo en la UI).
7. UI: pantalla de login y pantalla de elección de local, en español, táctil (botones ≥ 44 px).

## Archivos permitidos

`routes/api/auth/**`, `routes/api/venues/**`, `routes/api/staff/**`,
`shared/rbac.ts`, `shared/validation/auth.ts`, `shared/validation/venues.ts`,
`pages/login/**`, `pages/venues/**`, `pages/admin/staff/**`, `src/features/auth/**`,
`src/features/venues/**`, `src/features/staff/**`, `db/seed/auth.ts`.

## Archivos prohibidos

`db/schema.ts`, `db/migrations/**`, `db/seed.ts`, `package.json`, `vite.config.ts`, `env.ts`,
`wrangler.jsonc`, `.github/workflows/**`, `src/components/shell/**`, `pages/index.tsx`,
`playwright.config.ts`, `routes/api/menu/**`, `routes/api/tables/**`, `routes/api/orders/**`,
`routes/api/reports/**`, `shared/money/**`.

**Cambio ajeno necesario:** el shell (`src/components/shell/**`) necesita montar el selector de
local y el menú de usuario. No lo edites: entrega el componente `VenueSwitcher` y pide en el
informe que el integrador lo monte.

## Criterios de aceptación

- [ ] Un usuario con rol `mesero` no puede invocar endpoints de caja ni de admin (403), aunque
      llame la API directamente, no solo desde la UI.
- [ ] Un usuario no puede leer ni escribir datos de un local del que no es parte (403/404).
- [ ] `venue_id` activo: viene del servidor, se revalida por petición y no se puede falsificar
      manipulando el cliente.
- [ ] Cambiar de local cambia rol y permisos de inmediato (la UI y la API).
- [ ] `admin` puede crear personal con rol y local; un mesero no puede.
- [ ] Ninguna respuesta de API filtra hash de contraseña ni tokens.
- [ ] Sesión persistente tras recargar; cerrar sesión funciona.
- [ ] UI en español, usable con dedos, sin errores de consola.

## Tests que debe pasar

Unitarios y de API (mínimo por ruta: caso feliz, entrada inválida, sin sesión, rol insuficiente):

```bash
vp test
vp check
vp build
```

Casos que deben existir: login válido e inválido; ruta protegida sin sesión → 401; mesero en
endpoint de caja → 403; usuario de local A pidiendo datos de local B → 403; `venue_id` alterado
en el cliente → ignorado/rechazado.

## Entrega

SHA + informe, indicando: qué campos de `AuthUser` usaste, cómo confirmaste la disponibilidad
del plugin de roles, y la _solicitud de cambio_ para montar el `VenueSwitcher` en el shell.

## Riesgo conocido

Si la auth de Void exige migraciones adicionales que la tarea 01 no generó, **no inventes
migraciones**: repórtalo como bloqueo para el integrador (el esquema de auth lo define T01).
