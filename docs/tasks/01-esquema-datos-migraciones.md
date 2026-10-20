# 01 · esquema-datos-migraciones

**Fase:** base (secuencial) · **Dueño:** integrador · **Agente:** general (**razonamiento alto**)
**Rama sugerida:** `feat/t01-esquema` · **Worktree:** `~/projects/mesas-wt/01-esquema`
**SHA base:** `main` tras T00
**Depende de:** 00 · **Puerto asignado:** 5181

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
   foráneas, `ON DELETE` razonado) → commitear en `db/migrations/` con **prefijo numérico de dos
   o más dígitos y cero a la izquierda** (`0001_…`), porque el deploy compara el orden numérico y
   lexicográfico. Sin `seed.sql` dentro de `db/migrations/`.
4. `db/seed.ts` (runner) + módulos de seed por dominio en `db/seed/<dominio>.ts`:
   - `db/seed/venues.ts`: un local de ejemplo.
   - `db/seed/menu.ts`: **placeholder vacío** — el contenido lo aporta la tarea 03 (no lo escribas tú).
   - `db/seed/auth.ts`: usuario administrador inicial de ejemplo, **solo para desarrollo local**
     (contraseña de ejemplo claramente marcada; nunca una credencial real).
5. Verificar en local: `vp env exec -- npx void db reset` y `vp env exec -- npx void db seed`
   dejan la base creada y sembrada sin errores.
6. Actualiza `docs/PROJECT_CONTEXT.md` con el modelo de datos y `docs/SESSION_HANDOFF.md`.

## Archivos permitidos

`db/**` (schema, migraciones, seed), `docs/PROJECT_CONTEXT.md`, `docs/SESSION_HANDOFF.md`.

## Archivos prohibidos

`routes/**`, `pages/**`, `src/**`, `package.json`, `vite.config.ts`, `env.ts`, `wrangler.jsonc`,
`.github/workflows/**`. No implementes endpoints ni pantallas (son de las tareas 02–08).

## Criterios de aceptación

- [ ] `db/schema.ts` contiene las 10 tablas del plan con los campos clave acordados.
- [ ] El esquema de Better Auth está definido y las migraciones lo producen (verificable con
      `void db generate` + aplicar sobre SQLite en memoria).
- [ ] Cada columna marcada `unique`/`references` en el schema tiene su constraint en el SQL.
- [ ] Los nombres de archivo de migración ordenan igual numérica y lexicográficamente.
- [ ] `db reset` + `db seed` funcionan en local y son idempotentes.
- [ ] `vp check`, `vp test`, `vp build` en verde.
- [ ] `docs/PROJECT_CONTEXT.md` documenta el modelo de datos (tablas, relaciones, campos monetarios).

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

SHA + informe. **Entrega el nuevo SHA de `main`**: es la base que el integrador fijará en el prompt
de las tareas paralelas 02 y 03.

## Riesgos

- Si el esquema de auth no cuadra, el deploy a Cloudflare fallará cerrado más adelante (T09).
  Detecta el problema ahora, no en el deploy.
- La forma exacta de definir el esquema de auth puede variar entre versiones de Void: **lee la
  documentación instalada**, no asumas por memoria, y deja en el informe el comando y el archivo
  de doc que usaste.
