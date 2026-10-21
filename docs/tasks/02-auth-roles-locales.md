# 02 · auth-roles-locales

**Ejecutor:** `codex-xhigh` (núcleo de seguridad) → `free` (pantallas con contrato revisado).
**Motivo:** sesiones, roles y separación entre locales requieren revisión crítica; las pantallas pueden consumir ese núcleo sin decidir permisos.
**Separación previa al lanzamiento:** el coordinador debe fijar interfaces y archivos exclusivos de cada fase; nunca dos trabajadores simultáneos en esta tarjeta.
**Estado:** T02 integrada y publicada en main, squash `e007028` (T02+Playwright). Check sin avisos,8 unitarios y build en verde sobre main; UI13/124+2smoke y correctivo14/379 preservados, revisión final sin hallazgos. Push completado; sin deploy.

**Fase:** paralela O1 · **Dueño:** subagente · **Agente:** general (+ **explore** en la fase 1)
**Rama sugerida:** `feat/t02-auth` · **Worktree:** `~/projects/mesas-wt/02-auth`
**SHA base:** `a2044a795e55beb1248cc466a4e7d74239e087a4` (`main` con T01 integrada).
**Depende de:** 01 · **Puerto asignado:** 5182
**Paneles:** Martin/Neil/Angela/Diana/Megan/Julie/Adam cerrados. Adam usó Luna high confirmado por coordinador. Solo coordinador activo.

## Contrato y reparto aprobado para esta ejecución

La tarjeta y el plan son la especificación existente. No crear otra spec, instalar herramientas
o dependencias, enviar correos, usar datos reales ni modificar secretos. El coordinador revisa
cada fase antes de continuar. No iniciar T03/T04. Integrar en `main` requerirá otro OK.

### Fase A — núcleo, trabajador `codex-xhigh`

Dueño exclusivo: `auth.ts` (configuración nativa de Void), `routes/api/auth/**`,
`routes/api/venues/**`, `routes/api/staff/**`, `shared/rbac.ts`, `shared/auth/**`,
`shared/validation/{auth,venues,staff}.ts`, `db/seed/auth.ts`,
`pages/login/index.server.ts`, `pages/venues/index.server.ts`,
`pages/admin/staff/index.server.ts`, y los clientes públicos
`src/features/{auth,venues,staff}/api.ts`.
Puede actualizar esta tarjeta, `docs/PROJECT_CONTEXT.md` y `docs/SESSION_HANDOFF.md` con contratos
y evidencia. Tests propios: `shared/auth/**/*.test.ts` y `tests/t02/**` (sin configuración global).
No escribe TSX, estilos ni componentes. No modifica esquema, migraciones, paquetes, Vite,
`env.ts`, shell ni la portada. Si necesita un archivo compartido ajeno, presenta una solicitud
precisa al coordinador. Las rutas reales de documentación son `node_modules/void/docs/`.

Reglas del núcleo:

- Better Auth integrado en Void para autenticar; roles y pertenencias en `staff`.
  No activar plugins de roles ni inventar un segundo sistema de sesión.
- Todas las peticiones protegidas verifican identidad, pertenencia, rol y `staff.active`
  en servidor. Cambiar local invalida el contexto y los permisos anteriores inmediatamente.
  No confiar en roles, IDs de local o IDs de usuario enviados por el cliente.
- Cookie de local firmada, HttpOnly, SameSite y Secure en producción, vinculada a usuario/sesión;
  clave de servidor, nunca material público. Verificar Origin en escrituras con cookies.
  No introducir secretos propios ni usar claves constantes en producción.
- Deshabilitar registro público; altas exclusivamente desde la administración del local.
  Crear o vincular personal nunca modifica la contraseña ni el perfil global de un usuario
  ya existente, ni sus pertenencias en otros locales. Documentar los payloads exactos.
  Conservar al menos un administrador activo por local y prevenir escalada de privilegios.
- Implementar el cambio de contraseña inicial previsto por el plan con los mecanismos
  existentes; si exige migraciones o configuración fuera de alcance, presentar el bloqueo.
  No enviar emails ni implementar recuperación por correo en esta tarjeta.
- No devolver hashes, tokens de sesión ni secretos en JSON, logs o URLs: comprobar también
  login y get-session nativos de Better Auth. Conservar cookies HttpOnly y no-store.
- No devolver errores de login que permitan enumerar usuarios. Diferenciar 401 de 403 en
  las rutas protegidas. Los destinos de redirección siempre son internos y validados.
- Solo base D1 local nueva del worktree y fixtures sintéticos. Reset/seed de ESA base
  autorizado. No copiar `.env*`, `.void`, `.wrangler`, credenciales ni bases del proyecto base.

Contrato público mínimo (dejar tipos en `shared/auth/contracts.ts` y ratificar antes de fase B):

- `PublicUser = { id, name, email }`.
- `VenueMembership = { id, name, role: 'mesero' | 'caja' | 'admin' }`.
- `SessionContext = { user: PublicUser | null, venues: VenueMembership[],
  activeVenue: VenueMembership | null, permissions: Permission[],
  needsVenueSelection: boolean, needsPasswordChange: boolean }`.
- `GET /api/venues/session`: contexto público, sin tokens; sin sesión devuelve contexto vacío.
- `GET /api/venues`: locales activos del usuario, sin datos de locales ajenos.
- `POST /api/venues/active` con `{ venueId }`: revalidar pertenencia activa, firmar cookie,
  devolver el nuevo contexto. Con un solo local activo, selección automática en servidor.
- Autenticación: endpoints nativos `/api/auth/sign-in/email`, `/api/auth/sign-out`, cambio
  de contraseña y sesión de Better Auth. Usar clientes públicos de la fase A para consumirlos.
- `GET/POST /api/staff` y `PATCH /api/staff/:userId`: solo admin del local activo;
  respuesta pública `{ userId, name, email, role, active }`. Desactivar mediante `active=false`;
  nunca borrar historial. Entradas validadas con Valibot ya instalado.
- Errores de aplicación: `{ error: { code, message } }`, sin detalles internos.
- `shared/rbac.ts`: exportar `Role`, `Permission`, `can(context, permission)`,
  `requireVenue(c)`, `requirePermission(c, permission)` y `requireRole(c, minimumRole)`.
  Los helpers protegidos retornan `{ user: PublicUser, venue: { id, name }, role }` y
  comprueban en servidor; `requireRole(c, 'caja')` permite caja/admin. Matriz del plan.
- Los clientes `src/features/*/api.ts` exponen login, logout, cambio de contraseña,
  contexto, selección de local y CRUD de personal con tipos y errores estables. Ningún
  import de servidor, clave ni conexión de base puede llegar al bundle cliente.
- Landings de esta tarjeta: `/login`, `/venues`, `/admin/staff`. Tras login, `/venues`
  muestra elección si hay varios locales o el local ya seleccionado si hay uno.
  No enlazar automáticamente a `/tables`, todavía no implementada.

Si el enrutamiento nativo de Void exige ajustar una ruta o forma de error, comunicar la
evidencia y actualizar el contrato antes de delegar UI. Los permisos y tipos finales deben
quedar documentados para T03/T04; el gratuito consume el contrato y no lo diseña.

Aceptación de fase A: `vp check`, `vp test`, `vp build`; tests de API contra el runtime real
de Workers en puerto 5182, además de unitarios. Cubrir login correcto/incorrecto, sesión
persistente/logout, cookie adulterada o de otra sesión, 401/403, dos locales con roles distintos,
cambio de rol/desactivación inmediato, altas sin escalada, CSRF/Origin y ausencia de tokens.
No basta simular la autorización con mocks. Entregar commit local, evidencia y contrato estable.

### Fase B — pantallas, trabajador `free` tras revisión de fase A

Modelo del agente `build` configurado en OpenCode; sin fallback de pago. Dueño exclusivo:
`pages/{login,venues}/**/*.tsx`, `pages/admin/staff/**/*.tsx`,
`src/features/{auth,venues,staff}/components/**`, `src/features/{auth,venues,staff}/styles/**`.
Tests de UI y capturas de esta fase bajo `tests/t02/ui/**` y `docs/capturas/t02/**`.
No modifica `auth.ts`, rutas, loaders `.server.ts`, RBAC, validaciones, contratos, clientes
`api.ts`, seeds, esquema, configuración ni archivos del núcleo. Puede completar la entrega
en esta tarjeta y actualizar el handoff con los resultados de su fase.

UI en español: login y cambio de contraseña inicial, elección/local activo, administración de
personal y `VenueSwitcher`. Estados de carga, vacío, error, sin permisos y acción completada;
objetivos >=44px, teclado/foco visible, etiquetas y mensajes claros. Usar fuentes del sistema y
recursos locales; sin servicios externos. Consumir exclusivamente los clientes/tipos revisados.
El montaje del selector en el shell es solicitud para el integrador, no permiso para tocarlo.

Capturas nuevas antes de ajustes visuales y al terminar, en escritorio y móvil. Playwright
existente cuando esté disponible, sin instalarlo sin aprobación. Comprobar consola, requests
fallidos inesperados, overflow, formularios, persistencia, cambio de local y permisos visibles.
Nunca usar datos reales ni secretos en trabajadores gratuitos o capturas.

### Retorno crítico de UI — credenciales antes de hidratar

La prueba de navegador de B detectó que el envío nativo del formulario de acceso usa GET
antes de que React esté listo y coloca credenciales en la URL. Solo se usaron fixtures
sintéticos; no se han usado cuentas reales ni producción. Esperar a hidratar en los tests
no verifica la protección de ese envío. Este defecto de seguridad vuelve a `codex-xhigh`.

Antes de lanzarlo: B guarda su WIP y se cierra su panel. Un solo dueño del worktree.
Alcance exclusivo correctivo: `pages/login/index.tsx`,
`src/features/staff/components/StaffForm.tsx`, helpers de disponibilidad del formulario
bajo `src/features/auth/components/**`, `tests/t02/ui/**` y documentación de T02.
No tocar el núcleo ya aprobado, rutas, contratos/clientes/loaders, DB, paquetes o configuración.

Contrato adicional: todos los formularios que recogen contraseñas deben impedir envíos GET,
usar un destino interno fijo y proteger el envío antes de hidratar o si falla JavaScript.
Mantener las APIs JSON nativas existentes. Verificar con navegador real acceso, cambio inicial
y alta de personal, también sin JavaScript o con carga de scripts detenida: ninguna contraseña
debe aparecer en URL, redirecciones, logs del test ni capturas. Los tests deben esperar una
señal de disponibilidad de UI y respetar la selección automática de un único local. Registrar
fallos reales y sanitizar las URLs en los diagnósticos, sin imprimir queries de credenciales.
Entregar commit correctivo, checks y regresiones; revisión antes de devolver el resto a B.

### Handoff entre fases

Una fase activa a la vez. Al terminar A: revisión, commit y árbol limpio; se cierra su panel
antes de transferir la misma rama y worktree al trabajador B. No se comparten archivos mutables
ni se ejecutan dos trabajadores en ese directorio. B no cambia el núcleo; pide correcciones
con archivo y motivo. El coordinador las devuelve a Codex antes de continuar B.
La transferencia de fase no integra en `main`. El informe final distingue pruebas de A y B,
omisiones y solicitudes pendientes. Nadie hace push, merge, PR, deploy ni cambia secretos.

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

## Contrato preparado para devolver la fase B (aún no activar)

Depende de aceptar la corrección crítica de transición de local. Ejecutor `free`, mismo
modelo Build gratuito verificado, un único dueño. El coordinador restablecerá los fixtures
del D1 aislado antes de transferir; el gratuito no puede resetear, sembrar ni migrar.

El trabajo restante se limita a estilos/componentes de presentación, el verificador
`tests/t02/ui/t02-ui.mjs`, capturas y documentación. Quedan congelados el núcleo, los clientes,
loaders, contratos y configuración; también `pages/login/index.tsx`, `StaffForm.tsx`,
`FormAvailability.tsx`, `form-security.mjs` y, tras aprobarlos, las páginas de locales/personal
y `venue-transition.mjs`. Si una prueba necesita cambiar esos archivos, reportar al coordinador.

- Corregir expectativas del verificador: un único local se selecciona automáticamente;
  `admin2` solo tiene A; tras desactivarse en A, `admin` conserva B con rol caja.
- Esperar señales reales de disponibilidad, incluido `data-form-ready=true`, sin usar pausas
  arbitrarias para ocultar carreras. No imprimir excepciones/URLs/cuerpos sin sanitizar.
- Registrar por escenario método, pathname, estado y cantidad de respuestas negativas
  esperadas (401/403/409), distinguiéndolas de errores JavaScript y fallos de red. No ignorar
  globalmente errores de consola ni todas las respuestas de una ruta.
- Verificar acceso, persistencia/logout, contraseña inicial, selección y cambio de permisos,
  crear/vincular/editar/desactivar/reactivar, último administrador y pérdida de permiso propio.
- Probar un 401 real desde la pantalla: eliminar cookies del contexto solo en memoria y
  ejecutar una acción; comprobar limpieza y retorno al acceso. Probar también pérdida de rol
  desde otra sesión sintética y respuesta 403, sin mostrar el personal anterior.
- Capturas antes de cualquier ajuste visual y al finalizar: login, locales y personal en
  1440x900 y 390x844; contenido sintético de nombre de 80 caracteres y correo largo válido.
  Medir overflow antes/después. Revisar teclado/foco visible, objetivos de 44px y desconexión.
- Solo fixtures sintéticos y recursos locales. Sin secretos, `.env*`, estado de D1, identidad
  Git, cookies/tokens impresos, HAR, trazas, storageState ni modelo alternativo de pago.

Entregar suite general con cero fallos reales, capturas revisables, check/test/build, informe
honesto, commit local y árbol limpio. El coordinador verificará antes de pedir integrar T02.

## Entrega parcial de fase A — 2026-10-20

Único trabajador en `feat/t02-auth`, base `a2044a795e55beb1248cc466a4e7d74239e087a4`.
Sin TSX, estilos, componentes, cambios de esquema, paquetes, configuración ni secretos.
Se conserva la preparación de esta tarjeta recibida del coordinador. El SHA de entrega es
el commit local que contiene este informe (`git log -1`), sin integración ni acciones remotas.

### Contrato público para fase B y T03/T04

Fuente tipada: `shared/auth/contracts.ts`. La UI importa esos tipos y los clientes
`src/features/{auth,venues,staff}/api.ts`; nunca helpers de servidor ni `void/auth`.

| Endpoint                         | Entrada JSON                            | Respuesta pública                                                     |
| -------------------------------- | --------------------------------------- | --------------------------------------------------------------------- |
| `POST /api/auth/sign-in/email`   | `{ email, password }`                   | `{ user: { id, name, email } }`                                       |
| `POST /api/auth/sign-out`        | `{}`                                    | `{ success: true }`                                                   |
| `POST /api/auth/change-password` | `{ currentPassword, newPassword }`      | `{ user: { id, name, email } }`                                       |
| `GET /api/auth/get-session`      | —                                       | `{ user: { id, name, email } }` o `null`                              |
| `GET /api/venues/session`        | —                                       | `SessionContext`; anónimo: usuario/local nulos y listas vacías        |
| `GET /api/venues`                | —                                       | `VenueMembership[]` activas del usuario; sin sesión: 401              |
| `POST /api/venues/active`        | `{ venueId }`                           | nuevo `SessionContext`; pertenencia ajena/inactiva: 403               |
| `GET /api/staff`                 | —                                       | `PublicStaff[]` del local activo, incluidas pertenencias desactivadas |
| `POST /api/staff`                | `CreateStaffInput` descrito abajo       | `PublicStaff`, HTTP 201                                               |
| `PATCH /api/staff/:userId`       | `{ role?, active? }`, al menos un campo | `PublicStaff` del local activo                                        |

`SessionContext = { user, venues, activeVenue, permissions, needsVenueSelection,
needsPasswordChange }`. `VenueMembership = { id, name, role }`.
`PublicStaff = { userId, name, email, role, active }`. Roles: `mesero | caja | admin`.
Errores: `{ error: { code, message } }`; clientes lanzan `ApiError` con `status`, `code`,
`message`. Todos estos endpoints usan `no-store`. No se devuelve la sesión interna.

Alta: `{ mode: 'create', name, email, password, role }`. Cuenta existente: 409, sin modificarla.
Vínculo: `{ mode: 'link', email, role }`; no acepta nombre ni contraseña. Cuenta inexistente:
404; pertenencia ya existente: 409, incluso desactivada (usar PATCH). Nunca modifica perfil,
contraseña ni staff de otros locales. Solo admin del local activo puede operar personal.
Campos extra, roles desconocidos y entradas inválidas: 400. Email se normaliza a minúsculas;
nombre: 1–80 caracteres; contraseñas nuevas: 12–128. No hay registro público ni correo.

`shared/rbac.ts` exporta `Role`, `Permission`, `can`, `requireVenue`, `requirePermission`,
`requireRole`; los tres helpers protegidos son async y retornan `{ user, venue: { id, name }, role }`.
401 sin sesión; 403 sin local/permiso o con cambio de contraseña inicial pendiente.
`requireRole(c, 'caja')` permite caja y admin. `can` es una consulta pura sobre un contexto;
el servidor debe usar los helpers y filtrar cada consulta de negocio por `context.venue.id`.

Permisos comunes: `tables:read`, `orders:write`, `orders:request-bill`. Caja/admin añaden
`splits:write`, `payments:write`, `orders:close`, `reports:read`. Solo admin añade `menu:manage`,
`staff:manage`, `tables:manage`. `staff.active` y roles se consultan en el primario D1 por
petición. Un cambio de local sustituye el contexto y sus permisos. La cookie `mesas.venue`
se firma con material derivado del secreto nativo del servidor y ligado a usuario/sesión;
HttpOnly, SameSite=Lax y Secure en producción. Cookie inválida o sesión diferente exige
selección explícita; solo ausencia de cookie y una pertenencia permite selección automática.
Las escrituras exigen Origin exacto y JSON; rechazan Origin ausente, opaco o de otro origen.

El seed y las altas nuevas guardan un marcador `mesas:initial-password:<userId>` en
`verification`, sin datos de credenciales, hasta el cambio correcto. La contraseña inicial
bloquea los helpers de negocio; permite ver contexto, elegir local, cambiar contraseña y salir.
El cambio nativo fuerza revocar otras sesiones y rotar la actual; limpia marcador y cookie de
local. El seed repetido no restablece credenciales ni vuelve a marcar una cuenta ya existente.
No se fuerza un cambio retroactivo a cuentas existentes sin marcador.

Clientes: `login` y `changePassword` devuelven contexto actualizado; `logout`,
`getSessionContext`, `listVenues`, `selectVenue`, `listStaff`, `createStaff`, `updateStaff`.
Loaders: login entrega `{ context, destination }`, venues `{ context }`, staff `{ context, staff }`.
Redirigen a `/login` o `/venues` según sesión/cambio inicial/local; staff exige admin.
`next` solo acepta `/venues` y `/admin/staff`; login autenticado conduce a `/venues`.
Fase B debe añadir las vistas compañeras para registrar las páginas; no se probó UI ni navegación.

### Puente privado y límites verificados

Void 1.1.12 registra `/api/auth/*` antes que las rutas de archivos. Por ello `auth.ts` usa
hooks HTTP de Better Auth: limita los endpoints nativos y proyecta sus respuestas a datos
públicos, sin alterar el `getSession` interno de Void. Se consume el body una sola vez y se
eliminan Content-Length/Transfer-Encoding al reconstruir Request y Response. Las rutas propias
usan `c.json(...)` para conservar cookies y cabeceras. No hay una segunda sesión ni plugins de roles.
Better Auth instalado exporta el plugin admin; no se activa, por contrato, y `staff` decide roles.
Campos de `AuthUser` usados públicamente: únicamente id, name, email.

`shared/auth/native.ts` encapsula `c.get('__voidAuth')`, clave privada registrada en
`node_modules/void/dist/better-auth-shared-D-6z0q0f.mjs` por `runVoidAuthMiddleware`.
Reutiliza `$context.secret` para derivar la firma y `$context.password.hash` para altas, sin
copiar secretos, acceder a credenciales externas ni crear otra instancia de Better Auth.
Es una dependencia de implementación de Void 1.1.12, no una API pública estable: antes de
actualizar Void hay que revisar ese puente y repetir la suite HTTP. Si no está la instancia,
el helper falla cerrado con 500 público. Las respuestas no exponen `$context` ni sus datos.

`shared/auth/database.ts` inicia D1 con `first-primary`; usa Drizzle instalado y una conversión
de tipos acotada porque sus declaraciones aceptan D1Database y el objeto real es D1DatabaseSession.
Las operaciones usadas son prepare/batch, disponibles en esa sesión. El último admin se protege
con un único UPDATE condicional; altas nuevas usan batch atómico y revalidan al actor al escribir.

### Evidencia y estado de cierre

- `vp env exec -- npx void prepare`: OK.
- `vp env exec -- npx void db seed --file tests/t02/fixtures.ts`: OK; reset de D1 nuevo y sintético exclusivamente del worktree.
- `vp dev --host 127.0.0.1 --port 5182 --strictPort`: runtime real de Workers.
- `vp env exec -- node tests/t02/runtime.mjs`: **138 comprobaciones HTTP aprobadas**;
  integridad SQLite OK y cero FKs rotas. Login correcto/incorrecto y no enumeración, sesión,
  logout/expiración, 401/403, cookies falsas/de otra sesión/usuario, Origin/CSRF, roles distintos
  por local, cambios/desactivaciones inmediatos, alta/vínculo sin escalada, cambio inicial,
  revocación de sesión anterior y dos bajas de admin concurrentes conservando uno activo.
  Inspección recursiva de todas las respuestas, incluido login/get-session/cambio nativos:
  sin hashes ni tokens en JSON. Los tokens solo se manejan en memoria como cookies HttpOnly.
- Unitarios previos: 8 tests (incluido smoke), OK. Check previo sin advertencias, OK.
- Checks finales: `vp check`, `vp test` (8 tests) y `vp build`, OK.
- `vp env exec -- npx void db generate`: OK, sin cambios de esquema ni migraciones.
- Archivos prohibidos e historial de migraciones intactos; `git diff --check`, OK.

Los primeros intentos detectaron y corrigieron imports de codegen, tipos de insert-select,
conservación de headers/cookies, doble lectura del body y headers de longitud al transformarlo.
El sandbox bloqueó red/arranque de Workers y el log de Wrangler; se reejecutaron fuera con
las autorizaciones correspondientes. No se presenta ningún intento fallido como aprobado.

Pendiente: revisión del coordinador, fase B completa y sus pruebas de UI. El montaje futuro de
`VenueSwitcher` y menú de usuario en `src/components/shell/**` corresponde al integrador tras
recibir el componente de B. Sin otras solicitudes de archivos, dependencias o secretos.
Sin push, merge, PR, deploy ni aprobación del coordinador atribuida a esta entrega.

## Corrección de revisión P1/P2 — fase A

La revisión independiente NO aprobó 4c3e268. Las 138 comprobaciones anteriores no cubrían
lecturas atrasadas de sesión ni renovación pendiente durante mutaciones nativas.

- P1: `shared/auth/native-database.ts` configura el adapter Drizzle de la misma instancia
  nativa Better Auth con las tablas existentes y D1 first-primary. `auth.ts` lo suministra antes
  del getSession inicial de Void. Staff y sesión nativa ven revocaciones del primario; no se
  crea otra autenticación ni se cambian esquema, env, Vite o dependencias.
- P2: `session.disableSessionRefresh` se aplica solo a sign-in/email, change-password y sign-out.
  El hook after de get-session descarta sus Set-Cookie en esas peticiones, incluidas limpiezas
  de cookies expiradas preparadas por Void. La respuesta de la mutación es la única que emite
  la cookie final; el middleware ya no la sobrescribe. GET normal conserva renovación.
- Regresión HTTP completa: `vp env exec -- node tests/t02/runtime.mjs`, OK, **140 comprobaciones**
  sobre Workers real; añade contraseña/logout con sesión aún vigente y renovación diaria pendiente.
- Regresión compilada: tras `vp build`, detener vp dev y ejecutar
  `vp env exec -- node tests/t02/session-regressions.mjs`, OK, **16 peticiones HTTP en 5182**.
  Usa el Worker compilado sin modificar y middleware real; dos D1 nuevos bajo .void de este
  worktree, con SELECT unconstrained dirigido al lector atrasado y escrituras al primario.
  Demuestra que el lector conserva el token viejo tras revocarlo, pero contexto/staff/get-session
  nativo lo rechazan tras logout y cambio de contraseña. Verifica una sola cookie al rotar,
  siguiente petición autenticada, token anterior inválido y renovación normal todavía activa.
- El harness no reemplaza auth con mocks. El lector atrasado es una simulación local de selección
  de D1, no una prueba de infraestructura de replicación remota. Desactiva telemetría y cf externo;
  su clave Better Auth efímera sintética solo existe en memoria. No cambia secretos del proyecto.
- El puente privado __voidAuth y el orden de headers de Void 1.1.12 siguen siendo dependencias
  de implementación a revisar antes de actualizar. Se añade la dependencia del mapping de tablas
  y configuración del adapter nativo; el contrato público para B no cambia.

Checks correctivos finales: ver SESSION_HANDOFF. Fase B no iniciada y T02 no completa;
esta corrección necesita nueva revisión, sin aprobación atribuida ni acciones remotas.

## Revisión del coordinador y transferencia a B — 2026-10-20

Se rechazó `4c3e268` por sesiones en réplica y sobrescritura de cookies. La corrección
`cba6b2c8a5b006f258343aeb61788a05deacbf7d` pasó una segunda revisión independiente
(`codex review --base main -c model_reasoning_effort=high`) sin defectos accionables.
El coordinador repitió check, 8 unitarios, build, 140 HTTP y 16 regresiones del Worker
compilado: OK. También pasaron las 17 pruebas del esquema en memoria. El revisor no
pudo ejecutar la regresión HTTP por puerto ocupado; esa ejecución corresponde al
coordinador, no al revisor. La simulación de lector atrasado es local, no una réplica remota.

El panel A se cerró antes de transferir este worktree a B. El núcleo queda congelado
para B: solo pantallas, componentes/estilos y pruebas de UI dentro de su reparto.
No modificar sesiones, tipos, clientes, loaders, permisos, seeds, esquema ni configuración.
Un problema del núcleo se comunica al coordinador; no se corrige en la fase gratuita.
No hay integración en main ni acciones remotas autorizadas.

## Entrega parcial de fase B — 2026-10-20 (WIP, sin aprobación)

Trabajador `free` sobre `feat/t02-auth`, base `90c8341`. Solo se escribieron archivos del
reparto de B: `pages/login/index.tsx`, `pages/venues/index.tsx`, `pages/admin/staff/index.tsx`,
`src/features/{auth,venues,staff}/components/**`, `src/features/{auth,venues,staff}/styles/**`,
`tests/t02/ui/**` y `docs/capturas/t02/**`. Núcleo, loaders, clientes, RBAC, validaciones,
seed, esquema, migraciones, paquetes, configuración, env y shell sin tocar (verificado con
`git diff --exit-code` sobre esos paths).

Implementado: acceso con cambio de contraseña inicial; elección y local activo con recálculo
de rol y permisos al cambiar de local; administración de personal con alta separada (crear
cuenta / vincular cuenta existente), cambio de rol y desactivación/reactivación; componente
`VenueSwitcher` reutilizable; estilos con tipografía del sistema, botones de 44 px y foco
visible; verificador Playwright en `tests/t02/ui/t02-ui.mjs` que recibe la ruta del módulo
Playwright por argumento.

Verificación: `vp check` OK (sin advertencias), `vp test` OK (8 tests preexistentes) y
`vp build` OK. **Las pruebas de navegador fallaron**: el formulario se enviaba de forma nativa
antes de hidratar, con las credenciales en la URL. El coordinador derivó ese defecto de manejo
de credenciales a Codex `xhigh` y ordenó detener la fase B sin corregirlo ni repetir flujos.
El verificador además tenía expectativas que no coincidían con los fixtures (selección
automática con un solo local, pertenencias de `admin2`, pertenencia restante de `admin` en el
local B) y queda pendiente de ajuste.

Queda una captura: `docs/capturas/t02/v1/login-desktop.png`. **T02 no está completa**, la fase B
no está aprobada y no hay integración en `main` ni acciones remotas. Detalle y pendientes en
`docs/SESSION_HANDOFF.md`.

Solicitud de cambio al integrador (sin aplicar aquí): montar `VenueSwitcher` de
`src/features/venues/components/VenueSwitcher.tsx` y el menú de usuario en
`src/components/shell/**`, que es del integrador.

### Retorno crítico de UI — credenciales antes de hidratar

La prueba de navegador de B detectó que el envío nativo del formulario de acceso usa GET
antes de que React esté listo y coloca credenciales en la URL. Solo se usaron fixtures
sintéticos; no se han usado cuentas reales ni producción. Esperar a hidratar en los tests
no verifica la protección de ese envío. Este defecto de seguridad vuelve a `codex-xhigh`.

Antes de lanzarlo: B guarda su WIP y se cierra su panel. Un solo dueño del worktree.
Alcance exclusivo correctivo: `pages/login/index.tsx`,
`src/features/staff/components/StaffForm.tsx`, helpers de disponibilidad del formulario
bajo `src/features/auth/components/**`, `tests/t02/ui/**` y documentación de T02.
No tocar el núcleo ya aprobado, rutas, contratos/clientes/loaders, DB, paquetes o configuración.

Contrato adicional: todos los formularios que recogen contraseñas deben impedir envíos GET,
usar un destino interno fijo y proteger el envío antes de hidratar o si falla JavaScript.
Mantener las APIs JSON nativas existentes. Verificar con navegador real acceso, cambio inicial
y alta de personal, también sin JavaScript o con carga de scripts detenida: ninguna contraseña
debe aparecer en URL, redirecciones, logs del test ni capturas. Los tests deben esperar una
señal de disponibilidad de UI y respetar la selección automática de un único local. Registrar
fallos reales y sanitizar las URLs en los diagnósticos, sin imprimir queries de credenciales.
Entregar commit correctivo, checks y regresiones; revisión antes de devolver el resto a B.

Transferencia exclusiva desde `41c3855b7fadbfa2d4de09ef237d84f08d5c15c3`, árbol limpio.
Neil quedó detenido y su panel se cerró; informó servidor detenido, puerto 5182 libre.
El WIP pasó check, 8 unitarios y build, pero UI está FALLIDA y no aprobada. Conserva
las capturas y el informe previo. Solo se usaron fixtures sintéticos; hay una cuenta
de prueba adicional. Codex xhigh puede restablecer únicamente ese D1 sintético del
worktree cuando sea necesario, usando el seed de fixtures existente; nunca el del
proyecto base ni recursos remotos. No hay migraciones nuevas ni cambios al núcleo.

### Entrega de corrección crítica — Angela, Codex xhigh, 2026-10-21

Sobre `2204562`, acceso, cambio inicial y alta declaran POST con destino API interno fijo;
campos y botones permanecen bloqueados desde SSR hasta disponibilidad real tras hidratar,
con aviso visible. Conservan los clientes JSON. Sin JS no se habilitan; un envío HTML forzado
recibe 400 del backend existente, sin redirecciones ni eco de credenciales.

Regresión dedicada: `tests/t02/ui/form-security.mjs`, Chromium instalado externamente,
**22 escenarios y 342 comprobaciones OK**. Los tres forms se ejercitan en escritorio/móvil
sin JS, con scripts retrasados y fallidos, click/Enter rápidos y POST nativo forzado con canarios.
También pasan acceso inválido/válido, alta/conflicto y cambio inicial/nuevo acceso por JSON.
Se exigen 401/409 negativos específicos y se rechazan errores JS/fallos de red inesperados.
Diagnósticos sin queries, bodies ni cookies; sin HAR/traces/storageState. Capturas de seguridad
anónimas en `/tmp/mesas-t02-form-security`, sin capturas finales de fase B.

Checks correctivos: `vp check`, `vp test` (8 unitarios) y `vp build` OK. Diff congelado intacto.
Servidor 5182 detenido y puerto confirmado libre; no reset/seed ni acciones remotas. Dos pasadas
ejecutables dejaron dos cuentas sintéticas de seguridad nuevas solo en A; fixtures originales
sin cambios de pertenencias/roles. La primera pasada falló por comparación del canario en el
test, corregida antes de la repetición completa en verde; detalles en SESSION_HANDOFF.

Por priorización del coordinador, el verificador WIP `tests/t02/ui/t02-ui.mjs` y el resto de
capturas/suite B se dejan para después de revisar esta corrección. Antes de ejecutarlo hay que
sanitizar sus diagnósticos/capturas, esperar disponibilidad y corregir los supuestos de fixtures
documentados en SESSION_HANDOFF. **T02 y fase B continúan incompletas y sin aprobación final.**
No ampliar al núcleo ni reanudar al gratuito hasta la revisión del coordinador.

### Retorno crítico adicional — selección de local pendiente (2026-10-21)

Base: `96e24813d2f80b96f4701af46bf0d44683cf044d`. Coordinador repitió check,
8 unitarios y build: OK. La revisión independiente detectó P1: el enlace de
`pages/venues/index.tsx` a administrar personal sigue disponible mientras cambia
el local. Una navegación puede cargar A antes de que la cookie cambie a B;
las escrituras posteriores usarían B. La corrección pertenece a `codex-xhigh`.

Dueño exclusivo siguiente: Diana, Codex xhigh. Alcance: `pages/venues/index.tsx`,
regresión nueva específica en `tests/t02/ui/venue-transition.mjs` y documentación
T02. Solo si la reproducción muestra la misma carrera en la pantalla de personal,
puede ajustar `pages/admin/staff/index.tsx` para bloquear su navegación y acciones
mientras hay cambio de local, cierre de sesión o escritura pendiente.
Mantener congelados formularios de contraseñas, FormAvailability, form-security.mjs,
núcleo, API, loaders, contratos, DB y configuración. No modificar estilos ahora.

Bloquear toda entrada a administración durante una transición de local o logout;
conservar el contexto visible hasta confirmar o gestionar el error, sin permitir
operaciones sobre el contexto anterior. Probar con Chromium y dos pertenencias
administradoras sintéticas: retener la respuesta de selección, intentar navegar,
comprobar bloqueo y ausencia de carga de personal viejo; después liberar y verificar
personal/operaciones en el local nuevo. Incluir recuperación ante error y comprobar
bloqueo de controles concurrentes en personal. No resolverlo con un timeout fijo.
Datos solo sintéticos del D1 de este worktree, sin exportar credenciales/cookies.
Usar Playwright existente; sin paquetes nuevos ni acciones remotas. Informe,
check/test/build, commit local y árbol limpio antes de devolver la propiedad.
El P2 de correos largos y la suite general B quedan para después de esta revisión.

### Entrega del retorno P1 de transición — Diana, 2026-10-21

Base efectiva `de03907beb75156f7980e989f9a82f9b3e0c0824`, un solo trabajador.
En locales, la entrada a personal queda sin destino navegable y deshabilitada durante
selección, logout y antes de hidratar; `data-venue-ready` permite esperar disponibilidad
real. Los handlers bloquean concurrencia y un error de logout revalida el contexto.

Se reprodujo también el P1 de personal: durante sign-out retenido seguían habilitados
selector, altas y modificaciones. `busy` incluye ahora logout, carga y salida. Al cambiar
de local, se habilitan juntos contexto confirmado y lista correspondiente. Ante error
se recuperan ambos desde servidor; si falla la recuperación se limpia la vista y se sale
a locales, manteniendo el bloqueo. Sin sesión se vuelve al acceso.

Regresión específica `tests/t02/ui/venue-transition.mjs`, Chromium existente en Workers/D1
local 5182: **14 escenarios, 320 comprobaciones, 0 fallos**, escritorio y móvil, cuenta
sintética admin en A y B. Selección y logout con respuestas retenidas, ausencia de navegación
y carga vieja, escritura posterior en B sin afectar A, errores antes/después de procesar
selección, recuperación de contexto/lista retenida y controles concurrentes bloqueados.
Consola/JS, fallos de red inesperados y overflow: sin incidencias en la pasada final.
Capturas enmascaradas antes/después en `/tmp/mesas-t02-venue-transition`, fuera de Git.

La reproducción previa al arreglo dio cuatro fallos esperados tras corregir la espera de
hidratación del baseline; la primera regresión completa tuvo seis fallos por una espera
insuficiente de navegación del test, corregida antes de repetir 14/320 OK. Detalles honestos
en SESSION_HANDOFF. `vp check`, `vp test` (8 tests) y `vp build`: OK.

Solo las dos páginas, regresión nueva y docs T02; núcleo, APIs/loaders/contratos, DB/config,
componentes, formularios aceptados y estilos congelados intactos. Servidor propio detenido.
Sin reset/seed ni acciones remotas. Las cuentas adicionales son sintéticas y agregan admins:
**invalidan el supuesto de último admin hasta que el coordinador restablezca fixtures**.
Pendientes revisión independiente y repetición del coordinador antes de transferir B.
T02 y fase B siguen incompletas; no se amplió la suite B ni se abordó el P2 visual.

## Cierre de verificación parcial — 2026-10-21

Fuentes actuales: [relevo](../SESSION_HANDOFF.md), [checkpoint free](../handoffs/T02_FREE_CHECKPOINT.md)
y [correctivo crítico](../handoffs/T02_CONTEXT_RETURN.md). La revisión nueva encontró el P1
entre pestañas; `b00e09a` añade precondición de local esperado verificada en servidor,
recuperación de UI y prueba focalizada 14/379 en verde. Se permite adaptar mecánicamente
helpers de runtime, sesión y venue-transition al encabezado nuevo, sin repetir sus suites.
La fase gratuita corrigió overflow, pero falló dos pasadas generales antes de escenarios
funcionales: no aprobada. Siguiente ejecutor Luna; no se inició por cuota Codex al 20%.
Playwright `chore/playwright` unido solo a preparación; main y remoto intactos.
No iniciar otra tarjeta ni pedir OK de main como si T02 estuviera terminada.

Actualización de ahorro: la skill vigente indica continuar barato bajo 30%. Adam/Luna
retoma solo fase B desde `21462b7`, sin tocar núcleo. Revisión crítica: **espera cuota**.

## Entrega final de fase B — Luna, 2026-10-21

`e6ce321`, árbol limpio, informe [T02_LUNA_RESULT](../handoffs/T02_LUNA_RESULT.md).
13 escenarios/124 comprobaciones UI y smoke2/2 aprobados; desktop/móvil sin overflow
ni objetivos medidos <44px. Coordinador revisó diff y capturas, sin repetir suite UI.
Solo verificador y evidencia; ningún cambio al núcleo. Luna y servidor5182 cerrados.
Queda revisión crítica del delta `ec4ef7f..b00e09a` en espera cuota; no declarar T02
integrada ni pedir main/push como si esa revisión ya estuviera aprobada.

## Aceptación final de verificación — 2026-10-21,17:48

Tras recarga de cuota (99% confirmado), revisor independiente perfil critico Sol high,
modo read-only, revisó `ec4ef7f..b00e09a`: sin defectos accionables en precondición,
autorización/aislamiento, POST/PATCH, listado/SSR y recuperación sin reenvío.
[Informe y límites](../handoffs/T02_FINAL_REVIEW.md). No repitió suites aprobadas.
T02 verificada, sin integración a main ni push; ambos esperan OK explícito.

## Integración autorizada — 2026-10-21

OK explícito del usuario para integrar main y push. Squash de `feat/coordinacion-t02`
(`d4ffc28`) sobre main `a2044a7`; código idéntico a preparación revisada. Check sin
avisos,8 unitarios y build aprobados sobre main local. Push completado a origin/main (`e007028`), sin deploy.
No se repiten suites UI/HTTP aceptadas; informes previos conservan sus límites.

Publicación confirmada: `git push origin main` actualizó `efd0616..e007028`. Ajuste
exclusivo de tipos para el hook en database/native-database, sin cambio de JavaScript
compilado (mismos hashes), con check,8 unitarios,build y hook aprobados. Resultado
de CI en GitHub; no desplegado. La integración publicó también la base T01 previa.
