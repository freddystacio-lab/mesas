# Contexto del proyecto Mesas

Actualizado: 2026-10-20 · T01 integrada; T02 fase A en entrega parcial · Void 1.1.12 · D1/SQLite.

## Fuentes de verdad

- [Plan aprobado](PLAN.md): producto, permisos y reglas de dinero. Las correcciones de
  [tareas](tasks/README.md) prevalecen sobre sus referencias históricas a Void.
- [T01](tasks/01-esquema-datos-migraciones.md): alcance y evidencia de esta entrega.
- [Esquema](../db/schema.ts): contrato de tablas; [migraciones](../db/migrations/) y su
  `meta/` son una unidad versionada. [Estado actual](SESSION_HANDOFF.md).
- Documentación instalada: `node_modules/void/docs/guide/{quickstart,database,auth}.md`,
  `guide/database/d1.md`, `reference/cli/{database,setup}.md` e `integrations/cloudflare.md`.

## Modelo de datos implementado

Los identificadores de negocio son `text`, suministrados por la aplicación (por ejemplo,
`crypto.randomUUID()`). Las propiedades TypeScript son camelCase y las columnas de negocio
snake_case. Auth conserva exactamente sus nombres físicos camelCase y tablas singulares.

| Tabla / exportación                  | Datos y relaciones principales                                                                                                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `venues` / `venues`                  | Local; `name`, `timezone` (`America/Santiago`), `dayCutoffMinutes` (0–1439, default 0), `createdAt`.                                                                         |
| `staff` / `staff`                    | `userId` → auth, `venueId` → local, `role` (`mesero`, `caja`, `admin`), `active` (default true). Único `(userId, venueId)`.                                                  |
| `tables` / `tables`                  | Local, `label`, `zone`, `seats` (≥1), `active`. Etiqueta única por local.                                                                                                    |
| `categories` / `categories`          | Local, `name`, `sortOrder`.                                                                                                                                                  |
| `products` / `products`              | Local y categoría del mismo local; `name`, `priceClp`, `active`, `sortOrder`.                                                                                                |
| `orders` / `orders`                  | Local y mesa; `status`, `guestsCount`, `notes`, `billRequestedAt`, `openedBy`, `openedAt`, `closedBy`, `closedAt`, `updatedAt`. Actores referidos a `staff` del mismo local. |
| `order_items` / `orderItems`         | Local y cuenta; producto y categoría del mismo local, snapshots `productName`, `unitPriceClp`, `categoryId`, `categoryName`, cantidad `qtyMilli`, `notes`, `createdAt`.      |
| `splits` / `splits`                  | Una fila por porción de una cuenta, con `kind` (`igual`, `por_producto`), `parts`, `partNumber`, `subtotalClp`, `tipClp`, `status` (`pendiente`, `pagada`).                  |
| `split_items` / `splitItems`         | Local y cuenta; `splitId`, `orderItemId`, `qtyMilli`. PK `(splitId, orderItemId)`. Ambas referencias deben pertenecer a esa cuenta y local.                                  |
| `payments` / `payments`              | Local, cuenta y porción; `requestId`, `method` (`efectivo`, `tarjeta`, `transferencia`), `amountClp`, `tipClp`, `reference` opcional, `userId`, `paidAt`.                    |
| `user` / `userTable`                 | Usuario Better Auth; email único.                                                                                                                                            |
| `session` / `sessionTable`           | Sesión Better Auth; token único y usuario.                                                                                                                                   |
| `account` / `accountTable`           | Proveedor/credencial Better Auth y usuario.                                                                                                                                  |
| `verification` / `verificationTable` | Verificaciones Better Auth, con índice por identificador.                                                                                                                    |
| `messages` / `messages`              | Starter conservado: mismos campos, migración y comportamiento. Aún no es un recurso del negocio por local.                                                                   |

## Contratos para T02–T07

### Local y personal

Cada tabla de negocio dependiente de un local lleva `venueId`, incluso los ítems, porciones,
asignaciones y pagos. Las FKs compuestas impiden guardar relaciones entre locales; no conceden
autorización para leer ni escribir. **T02 debe verificar por petición la identidad, el local,
el rol y `staff.active = true` en servidor**, también cuando la sesión siga vigente. El cliente
no decide el local confiable. Un usuario puede estar activo en un local y desactivado en otro.

`staff` se desactiva con `active = false`; no se elimina para revocar acceso. Las referencias
de cuentas y pagos usan `ON DELETE RESTRICT`, y la propia pertenencia impide borrar el usuario
de auth. T02 debe conservar esas filas y explicar el bloqueo si intenta una eliminación.

### Cuentas e ítems

El índice parcial `orders_one_open_table_unique` permite una sola cuenta `abierta` por
`(venueId, tableId)`, incluso ante inserciones concurrentes. No hay columna de estado de mesa:
sin cuenta abierta = libre; con ella = ocupada o pidiendo la cuenta según `billRequestedAt`.
Cerrar exige `closedAt` y `closedBy`; una cuenta abierta no los lleva. `closedAt >= openedAt`.

T04 todavía debe comprobar que la mesa esté activa. T05 debe escribir el snapshot de nombre,
precio **y categoría** al agregar el producto. La categoría histórica permite que T07 reporte
la venta original aunque se renombre o recategorice el menú. Las notas de cuenta e ítem tienen
máximo de 200 caracteres. T05/T06 deben actualizar `updatedAt` explícitamente: no hay trigger
automático ni bloqueo de escritura de cuentas pagadas/cerradas implementado en T01.

### Dinero, cantidades, porciones y pagos

- Todos los campos `*Clp`/`*_clp` son `INTEGER` con `CHECK typeof(...) = 'integer'` y rango
  0–9.007.199.254.740.991. Se rechazan fracciones, negativos, texto no numérico y valores fuera
  del rango seguro de JavaScript. SQLite puede normalizar texto numérico o `1.0` a un entero;
  la API también debe validar el tipo de entrada. Multiplicaciones y sumas deben evitar overflow
  (usar aritmética entera/`bigint` cuando haga falta), y validar el resultado antes de persistir.
- `qtyMilli`/`qty_milli` es un entero seguro positivo: `1000` = una unidad, `500` = media unidad.
  Se usa en `orderItems` y `splitItems`; no existe columna `qty` decimal.
- `splits` representa **cada porción**, no una cabecera de división. `parts` es el total de
  porciones y `partNumber` su posición 1..parts; `(venueId, orderId, partNumber)` es único.
  Sin división se crea una porción `igual`, `parts = 1`, `partNumber = 1`. T06 debe mantener
  coherentes todas las porciones y validar asignaciones y sumas dentro de una operación atómica.
- Cada porción admite un pago completo (`payments_split_unique`); no se modelan abonos ni pagos
  mixtos. **`amountClp` incluye propina**: `subtotalClp + tipClp`; `tipClp` se guarda aparte para
  reportes. La base exige `amountClp >= tipClp`. T06 verifica la igualdad contra la porción, que
  todas estén pagadas al cerrar y que se conserve un único medio de pago por cuenta en v1.
- Idempotencia: `requestId` obligatorio, máximo 200 caracteres, único por local, además de un
  solo pago por porción. T06 debe resolver un reintento buscando `(venueId, requestId)`, devolver
  el mismo resultado y rechazar reutilización con datos distintos. La restricción impide el
  duplicado; aún no existe el endpoint de reintento ni se ha probado su concurrencia HTTP.
- La base no comprueba sumas entre filas, redondeos, exceso de cantidad asignada, permisos por
  rol ni inmutabilidad tras pago/cierre: son verificaciones de T05/T06. No se impone un límite de
  propina respecto al subtotal; esa decisión sigue en T06 según su tarjeta.

### Fechas y borrado

Fechas de negocio y auth: `INTEGER` Unix en milisegundos con modo Drizzle `timestamp_ms`
(TypeScript `Date`). Los defaults de negocio usan `unixepoch() * 1000`, con precisión de
segundos; la aplicación puede suministrar milisegundos. Auth requiere sus fechas explícitas.
Solo `messages.created_at` conserva el texto del starter.

`ON DELETE RESTRICT` conserva locales, personal, mesas, productos, categorías y cuentas
referenciados. T03 puede borrar productos sin ítems y categorías sin referencias; con historial
debe desactivar el producto. Una categoría referenciada no se borra, aunque sus productos se
desactiven. `CASCADE` solo elimina sesiones/cuentas auxiliares al borrar un usuario sin staff,
y asignaciones `split_items` al borrar una porción sin pago. No hay borrado silencioso de pagos.

## Auth y migraciones

Las cuatro tablas explícitas de auth se obtuvieron del generador instalado de Void 1.1.12
(`dist/drizzle-*.mjs`, `generateVoidAuthDrizzleSchema`), con proveedores `['email']` y sin
configuración ni secretos reales. Se mantuvieron nombres, tipos, índices y referencias;
solo se hicieron explícitos los nombres de los UNIQUE que Void ya genera por defecto.
No se inventó un esquema de auth ni se ejecutó una CLI externa de Better Auth.

La migración nueva es aditiva: `20261020195521_special_invisible_woman.sql`. La original
`20261020180928_foamy_nick_fury.sql` y su snapshot siguen intactos. El formato real del generador
es `YYYYMMDDHHmmss_nombre.sql` (14 dígitos); véase `guide/database.md` y
`reference/cli/database.md#void-db-rename-migrations` instalados. `dist/collect-*.mjs` ordena por
nombre. La prueba compara orden numérico, lexicográfico y journal; no se renombra la historia.
El coordinador aceptó esta corrección a la exigencia histórica de cero inicial el 2026-10-20.

Al habilitar auth, `runGenerate` en `dist/db-*.mjs` añade `.void/better-auth-schema.ts` al esquema
de Drizzle. La prueba reproducible `db/tests/auth-generation.mjs` activa auth en una copia
temporal independiente, copia las dependencias instaladas y compara hashes de todo el historial
antes/después de generar dos veces. No copia `.env*`, `.void`, `.wrangler`, Git ni credenciales.
La evidencia y resultado de esa ejecución están en T01.

## Seed y verificación

`void db seed` **resetea la base local** antes de ejecutar `db/seed.ts`; no sirve para poblar
una base con datos que se quieran conservar. Los módulos del runner son además idempotentes
si se invocan sobre la misma base sin reset: no duplican datos, reemplazan contraseña ni
reactivan personal. Solo crea un mensaje, el local `dev-venue-sucursal` llamado Sucursal y un
administrador de ejemplo; menú y mesas de negocio corresponden a T03/T04.

Credencial pública y **solo de desarrollo local**: `admin@mesas.invalid`, contraseña
`Solo-Desarrollo-Mesas-2026!` (definida en `db/seed/auth.ts`). Se guarda con `hashPassword` de
Better Auth instalado; la prueba usa las opciones reales de contraseña de Void y verifica
login válido/rechazo de contraseña incorrecta. No es una credencial de producción. T02 sigue
a cargo de habilitar auth, sus pantallas, permisos y el cambio de contraseña inicial del plan.

Comandos complementarios a `vp check`, `vp test`, `vp build`:

```bash
vp env exec -- npx void db generate
vp env exec -- npx void db reset
vp env exec -- npx void db seed
vp env exec -- node --test --test-isolation=none db/tests/schema.test.mjs
vp env exec -- node db/tests/local-integrity.mjs
vp env exec -- node db/tests/auth-generation.mjs
```

La suite específica tiene 17 casos y usa SQLite en memoria con FKs activas y tres locales;
el modo sin aislamiento permite que Node/Jiti registre y muestre todos los casos. `vp test`
mantiene su smoke test existente y **no descubre `db/**`**. El chequeo local abre únicamente
el archivo D1 propio de este worktree en modo lectura tras reset/seed. La prueba de generación
retiene su copia en `/tmp/mesas-t01-auth-*` para inspección. No requiere paquetes nuevos.

## T02 fase A: contrato y límites

Núcleo implementado en `feat/t02-auth`, sin integrar en main ni aprobar por el coordinador;
T02 sigue incompleta hasta fase B. Contrato tipado: `shared/auth/contracts.ts`.
[Entrega parcial y endpoints exactos](tasks/02-auth-roles-locales.md#entrega-parcial-de-fase-a--2026-10-20).
Las referencias anteriores a T02 como futura se conservan como contexto de T01; su núcleo
ya revalida identidad, local, rol y `staff.active` en cada petición desde el primario D1.

UI: usar exclusivamente `src/features/{auth,venues,staff}/api.ts` y tipos públicos. No importar
servidor. Las páginas `.server.ts` ya existen, pero no hay TSX de esta fase ni páginas nuevas
probadas en navegador. Landings de B: `/login`, `/venues`, `/admin/staff`; sin salto a `/tables`.

Auth nativa configurada en `auth.ts`: registro público bloqueado, Origin exacto en escrituras,
respuestas por lista de campos públicos y cookies HttpOnly; no hay tokens/hashes en JSON.
Altas `mode=create` y vínculos `mode=link` no alteran cuentas existentes ni staff de otros locales.
Cambio inicial persistido mediante marcador en la tabla verification existente, sin migraciones;
cambio correcto revoca sesiones, rota la actual y elimina el marcador. Solo cuentas nuevas llevan
marcador; no se modifica retroactivamente a usuarios existentes. Sin recuperación por correo.

Puente privado `shared/auth/native.ts`: instancia `__voidAuth` de runVoidAuthMiddleware, comprobada
leyendo `node_modules/void/dist/better-auth-shared-D-6z0q0f.mjs` de Void 1.1.12. Solo se usa en
servidor para hash nativo y derivación de firma por usuario/sesión. No es API pública: cualquier
actualización de Void exige revisar el puente y repetir la suite; su ausencia falla cerrado.
No se introdujeron secretos propios; Void mantiene su secreto nativo y su modo local de desarrollo.

Verificados: 138 casos HTTP sobre Workers real, con fixtures sintéticos del D1 nuevo del worktree,
sin exposición de tokens en JSON, revocación inmediata y protección concurrente del último admin.
Comandos finales y checkpoint: [SESSION_HANDOFF](SESSION_HANDOFF.md). No se verificó UI ni producción.

### Corrección tras revisión de 4c3e268 (P1/P2)

La entrega inicial no fue aprobada. Su revalidación de staff en el primario no garantizaba que
Void leyera también la sesión nativa desde el primario. `auth.ts` configura ahora la misma
instancia Better Auth con `nativeDatabase` (`shared/auth/native-database.ts`), usando su adapter
Drizzle instalado, las cuatro tablas existentes y D1 first-primary. Se aplica antes de resolver
getSession en el middleware. El fallback de defaults solo permite la introspección sin bindings
durante codegen; en ejecución normal se suministra DB. El contrato público sigue igual.

Void añade después de la ruta los headers de su getSession previo. Durante mutaciones nativas
se desactiva la renovación y el hook get-session descarta sus Set-Cookie, evitando sobrescribir
la cookie nueva de login/cambio o la eliminación de logout. En peticiones normales se conserva
la renovación diaria. No hay cambios en el runtime de Void, Vite, env ni dependencias.

Evidencia correctiva: 16 peticiones de tests/t02/session-regressions.mjs con Worker compilado,
middleware Void real y dos D1 nuevos sintéticos; uno conserva el token ya revocado mientras el
primario lo rechaza. Incluye rotación/logout de sesión con renovación pendiente, cookie nueva
válida en la siguiente petición, token viejo inválido y renovación normal todavía activa.
Además, runtime.mjs pasa 140 comprobaciones HTTP en Workers de desarrollo. El lector atrasado
es una simulación controlada de selección de D1 local, no una réplica remota desplegada.
T02 sigue incompleta; fase B y revisión correctiva del coordinador pendientes.
