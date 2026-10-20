# 01 · esquema-datos-migraciones

**Ejecutor:** `codex-xhigh`.
**Motivo:** define la base de datos, las migraciones y las restricciones que protegen dinero y datos.
**Estado de delegación:** integrada localmente en `main` el 2026-10-20 mediante squash autorizado; comprobaciones de integración aprobadas.
**Entrega revisada:** `facf3cd5ce1f8296ea31781db519f6386fc56425` (rama `feat/t01-esquema`).

**Fase:** base (secuencial) · **Dueño:** integrador · **Agente:** general (**razonamiento alto**)
**Rama sugerida:** `feat/t01-esquema` · **Worktree:** `~/projects/mesas-wt/01-esquema`
**SHA base:** `8dd81f4742b86607be090d64743a08dcf0790fd8` (`main` tras T00; comprobado con `git fetch origin`)
**Depende de:** 00 · **Puerto asignado:** 5181
**Panel asignado:** `Georgia` (Herdr; Codex con esfuerzo `xhigh`).

## Aclaraciones del coordinador para esta ejecución

- Esta tarjeta y el plan aprobado son el contrato de T01. Documentar decisiones técnicas
  reversibles en `docs/PROJECT_CONTEXT.md`; no crear otra spec fuera del alcance.
- No instalar herramientas ni dependencias nuevas. Se pueden copiar las dependencias ya
  instaladas desde el proyecto base a este worktree, sin enlazar carpetas mutables.
- Leer las rutas reales de documentación en `node_modules/void/docs/`; las referencias
  históricas a `node_modules/void/skills/void/docs/` pueden no existir.
- Conservar la compatibilidad con el starter que aún use `messages`: no modificar sus rutas
  ni eliminar datos existentes. Si hay un impedimento, informar antes de ampliar alcance.
- Revisar también los requisitos de T04–T06: una cuenta abierta por mesa, cantidades en
  milésimas, notas e idempotencia de pagos. Deben poder implementarse sin nuevas migraciones.
- Reset y seed solo en la base local nueva del worktree. No copiar `.void`, `.wrangler`,
  `.env*` ni datos del proyecto base; no usar bases remotas ni credenciales reales.
- Un test de esquema puede vivir bajo `db/**` y tener comando propio si `vp test` no lo
  descubre; no modificar `vite.config.ts`. Documentar el comando y resultado reales.
- Hacer commit local e informar SHA, archivos, pruebas y riesgos. No delegar a otros agentes
  ni realizar merge, push, PR, deploy o cambios de secretos.

## Objetivo

Definir **toda** la estructura de datos del sistema y dejarla migrada, incluyendo el esquema de
Better Auth, de forma que las tareas paralelas solo escriban código de aplicación y nunca
migraciones. Esto es deliberado: el esquema y las migraciones son archivos compartidos con
estado mutable y no se pueden repartir entre agentes.

## Qué hacer

1. `db/schema.ts` (Drizzle, helpers de `void/schema-d1`) con las tablas del plan:
   `venues`, `staff`, `tables`, `categories`, `products`, `orders`, `order_items`, `splits`,
   `split_items`, `payments`. Respetar: precios y montos en **enteros CLP**; snapshot de
   `product_name` y `unit_price_clp` en `order_items`; índices por `venue_id` y por
   `table_id`/`status`; `unique (user_id, venue_id)` en `staff`.
2. **Esquema de Better Auth** en el mismo `db/schema.ts` (el backend de Cloudflare propio exige
   migraciones versionadas que produzcan el esquema de auth; la plataforma no lo hace por ti).
   Verifica en `node_modules/void/skills/void/docs/guide/auth.md` y
   `docs/integrations/cloudflare.md` cómo debe quedar. Si no puedes generarlo con una herramienta,
   defínelo a mano siguiendo el esquema oficial de Better Auth y **repórtalo** en el informe.
   `.unique()` y `.references()` en Drizzle son opt-in: deben quedar explícitos, con nombre de
   constraint único.
3. Migraciones: `void db generate` → revisar el SQL a mano (nombres de tabla, `UNIQUE`, claves
   foráneas, `ON DELETE` razonado) → commitear en `db/migrations/` con el formato real de Void
   1.1.12, **`YYYYMMDDHHmmss_nombre.sql` (14 dígitos)**. Conservar nombres e historia existentes
   y probar igualdad del orden numérico/lexicográfico/journal. Adaptación aceptada por el
   coordinador el 2026-10-20; fuentes instaladas: `docs/guide/database.md`,
   `docs/reference/cli/database.md#void-db-rename-migrations` y `dist/collect-*.mjs` de Void.
   Sin `seed.sql` dentro de `db/migrations/`.
4. `db/seed.ts` (runner) + módulos de seed por dominio en `db/seed/<dominio>.ts`:
   - `db/seed/venues.ts`: un local de ejemplo.
   - `db/seed/menu.ts`: **placeholder vacío** — el contenido lo aporta la tarea 03 (no lo escribas tú).
   - `db/seed/auth.ts`: usuario administrador inicial de ejemplo, **solo para desarrollo local**
     (contraseña de ejemplo claramente marcada; nunca una credencial real).
5. Verificar en local: `vp env exec -- npx void db reset` y `vp env exec -- npx void db seed`
   dejan la base creada y sembrada sin errores.
6. Actualiza `docs/PROJECT_CONTEXT.md` con el modelo de datos y `docs/SESSION_HANDOFF.md`.

## Archivos permitidos

`db/**` (schema, migraciones, seed), `docs/PROJECT_CONTEXT.md`, `docs/SESSION_HANDOFF.md`,
`docs/tasks/01-esquema-datos-migraciones.md` (solo estado, decisiones y entrega).

## Archivos prohibidos

`routes/**`, `pages/**`, `src/**`, `package.json`, `vite.config.ts`, `env.ts`, `wrangler.jsonc`,
`.github/workflows/**`. No implementes endpoints ni pantallas (son de las tareas 02–08).

## Criterios de aceptación

- [x] `db/schema.ts` contiene las 10 tablas del plan con los campos clave acordados.
- [x] El esquema de Better Auth está definido y las migraciones lo producen (verificable con
      `void db generate` + aplicar sobre SQLite en memoria).
- [x] Cada columna marcada `unique`/`references` en el schema tiene su constraint en el SQL.
- [x] Los nombres de archivo de migración ordenan igual numérica y lexicográficamente.
- [x] `db reset` + `db seed` funcionan en local y son idempotentes.
- [x] `vp check`, `vp test`, `vp build` en verde.
- [x] `docs/PROJECT_CONTEXT.md` documenta el modelo de datos (tablas, relaciones, campos monetarios).

## Tests que debe pasar

```bash
vp check
vp test
vp build
vp env exec -- npx void db reset
vp env exec -- npx void db seed
```

Además, un test de integración de esquema (opcional pero recomendado): aplicar las migraciones
sobre una base SQLite en memoria y comprobar que las tablas y constraints esperados existen.

## Entrega

SHA local de `feat/t01-esquema` + informe, con las verificaciones y decisiones tomadas.
No modificar `main`: el coordinador revisará la entrega y pedirá autorización para integrarla.
Solo después de integrar se fijará la base para las tareas siguientes.

## Riesgos

- Si el esquema de auth no cuadra, el deploy a Cloudflare fallará cerrado más adelante (T09).
  Detecta el problema ahora, no en el deploy.
- La forma exacta de definir el esquema de auth puede variar entre versiones de Void: **lee la
  documentación instalada**, no asumas por memoria, y deja en el informe el comando y el archivo
  de doc que usaste.

## Informe de entrega — 2026-10-20

- Rama: `feat/t01-esquema`; worktree: `/home/freddy/projects/mesas-wt/01-esquema`; base:
  `8dd81f4742b86607be090d64743a08dcf0790fd8`. Trabajador único, sin otras tarjetas ni delegación.
- SHA de implementación verificada: `d2c65c67750598fd85d2ee44080df530be06421b`.
  El commit siguiente solo registra este SHA en la tarjeta. Su SHA final se obtiene con
  `git rev-parse feat/t01-esquema` y se comunica en la entrega; no se repiten tests/build por
  ese cierre documental. Identidad Git configurada conservada; checkout limpio al entregar.
- Archivos: `db/schema.ts`, `db/seed.ts`, `db/seed/{venues,auth,menu}.ts`,
  `db/migrations/20261020195521_special_invisible_woman.sql`,
  `db/migrations/meta/{20261020195521_snapshot.json,_journal.json}`,
  `db/tests/{schema.test,local-integrity,auth-generation}.mjs`, `docs/PROJECT_CONTEXT.md`,
  `docs/SESSION_HANDOFF.md` y esta tarjeta.
- Resultado: diez tablas del negocio y cuatro de Better Auth, con `messages` intacta; FKs
  compuestas, CLP enteros, milésimas, notas, cuenta abierta única, pagos idempotentes y únicos
  por porción, snapshots de nombre/precio/categoría y baja lógica mediante `staff.active`.
- Seed modular: un local Sucursal, admin público de ejemplo **solo de desarrollo**, mensaje
  compatible y menú placeholder para T03. Sin paquetes nuevos, secretos ni estado del proyecto base.

### Verificaciones ejecutadas

| Comando                                                                     | Resultado                                                                                                                                                                                             |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vp env exec -- npx void db generate`                                       | OK; nueva migración aplicada por Void sobre SQLite vacío; segunda ejecución sin cambios.                                                                                                              |
| `vp check`                                                                  | OK; formato, lint y tipos.                                                                                                                                                                            |
| `vp test`                                                                   | OK; 1 smoke existente. No descubre `db/**`.                                                                                                                                                           |
| `vp build`                                                                  | OK; bundles cliente y SSR.                                                                                                                                                                            |
| `vp env exec -- npx void db reset`                                          | OK; 2 migraciones en el D1 nuevo de este worktree.                                                                                                                                                    |
| `vp env exec -- npx void db seed` (dos veces)                               | OK; conteos reproducibles. El comando resetea antes de sembrar.                                                                                                                                       |
| `vp env exec -- node --test --test-isolation=none db/tests/schema.test.mjs` | OK; 17 casos, incluidos FKs/UNIQUE/CHECK reales, tres locales, cuenta única, milésimas, notas, pagos, preservación de messages, desactivación, seed repetido sin reset y login/rechazo de contraseña. |
| `vp env exec -- node db/tests/local-integrity.mjs`                          | OK; `integrity_check = ok`, `foreign_key_check = []`, ambas migraciones registradas; local/usuario/cuenta/staff/mensaje = 1 cada uno y menú = 0.                                                      |
| `vp env exec -- node db/tests/auth-generation.mjs`                          | OK; auth activa en `/tmp/mesas-t01-auth-CEHhqu`, ambos esquemas en configuración Drizzle, dos generaciones sin colisiones, hashes del historial idénticos y ninguna migración redundante.             |

Duraciones orientativas: suite específica ~2 s, smoke ~0,2 s y build ~2 s de compilación;
reset/seed y comprobación local de segundos. Compatibilidad auth copia ~931 MB de dependencias
ya instaladas a `/tmp`, sin enlaces mutables ni instalación; conserva la copia para inspección.

### Decisiones, riesgos y límites

- Auth se obtuvo del generador **instalado** `generateVoidAuthDrizzleSchema` en
  `node_modules/void/dist/drizzle-*.mjs`, conservando nombres físicos, índices y `timestamp_ms`.
  Los nombres explícitos de UNIQUE coinciden con sus defaults. No se definió a mano desde
  memoria ni se ejecutó una CLI externa de Better Auth.
- Fuentes leídas: `node_modules/void/docs/guide/{quickstart,database,auth}.md`,
  `guide/database/d1.md`, `reference/cli/{database,setup}.md` e `integrations/cloudflare.md`.
  La prueba de activación reproduce `runGenerate` de `dist/db-*.mjs`, que incorpora
  `.void/better-auth-schema.ts`; solo crea `auth.ts` en la copia temporal.
- Adaptación aprobada de prefijos: 14 dígitos, sin renombrar migración/snapshot original.
  Las pruebas demuestran orden numérico/lexicográfico/journal idéntico y conservación de filas,
  estructura y AUTOINCREMENT de `messages` al migrar con datos existentes.
- T02 debe verificar **`staff.active` por petición**, además de identidad, local, pertenencia y
  rol. Se desactiva personal para conservar historial; borrar staff o usuario con pertenencia
  falla por `RESTRICT`. Las FKs no sustituyen autorización ni rechazan por sí solas un actor inactivo.
- T03 debe desactivar productos con ítems históricos: su borrado falla por `RESTRICT`.
  Categorías con productos o snapshots tampoco se borran; mesas/locales referenciados se
  conservan. Solo hay cascada en auxiliares de auth y asignaciones de porción eliminable sin pago.
  T05 debe poblar también el snapshot de categoría.
- Cada fila `splits` es una porción (`parts` total, `partNumber` posición); sin división = una
  parte. `amountClp` **incluye propina**, con un pago completo por parte. T06 valida sumas,
  asignaciones, medio único por cuenta, cierre y reintentos con igual payload. La base impide
  duplicados; aún no existe endpoint idempotente ni se probó concurrencia HTTP.
- El contrato completo está en [PROJECT_CONTEXT](../PROJECT_CONTEXT.md). T05/T06 deben evitar
  overflow al calcular, definir redondeos, actualizar `updatedAt` e impedir cambios tras pago/cierre.
  Las sumas entre filas y la propina mayor al subtotal siguen en esas tarjetas.
- Login probado con adaptador y opciones reales de Void sobre SQLite en memoria. Auth de la
  app sigue sin habilitarse hasta T02. UI, endpoints nuevos, concurrencia HTTP y despliegue no
  se probaron (fuera de alcance). Los tests de esquema tienen comando propio sin cambiar
  `vite.config.ts`; los que usan internos de Void requieren revisión al actualizarlo.
- Fallos corregidos: primer generate rechazó un parámetro dentro de CHECK; se sustituyó por
  literal y regeneró. Primer check detectó formato; se corrigió. El aviso `Invalid password`
  del caso de contraseña incorrecta es esperado. No quedan esos fallos pendientes.
- Solicitudes de cambio a archivos ajenos / dependencias: **ninguna**. `main` queda para revisión
  e integración posterior del coordinador. No se hizo merge, push, PR, deploy ni cambios de secretos.

## Revisión e integración del coordinador

- Entrega revisada: `facf3cd5ce1f8296ea31781db519f6386fc56425`; registro de coordinación:
  `8e377b1`. El usuario autorizó integrar ambos localmente en `main` el 2026-10-20.
- Revisados los 14 archivos del trabajador dentro de su alcance. La migración original,
  su snapshot, dependencias, configuración, rutas y pantallas se conservaron.
- El coordinador repitió los checks, los 17 casos de esquema, generación sin cambios,
  reset/seed del D1 exclusivo del trabajador, integridad y compatibilidad de auth en copia temporal.
- `codex review --base main -c model_reasoning_effort=high`: sin defectos accionables.
- Se conserva íntegro el informe del trabajador y se incorporan la clasificación vigente
  de ejecutores y la dependencia T03 → T02 del registro de coordinación.
- Las comprobaciones sobre el resultado integrado se registran en `docs/SESSION_HANDOFF.md`.
  Push, PR y deploy siguen fuera de esta autorización.
- Sobre el contenido integrado en `main`: `void prepare`, `vp check` (sin advertencias),
  `vp test` (1 smoke), `vp build`, 17 casos de esquema y `void db generate` sin cambios, todos OK.
  `db/**` coincide exactamente con `facf3cd`; no se ejecutó reset ni seed en el proyecto base.
  Las ramas y el worktree original se conservan para trazabilidad.
