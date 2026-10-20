# 03 · menu-catalogo

**Ejecutor:** `codex-high` (completar contrato) → `free` (implementación).
**Motivo:** el catálogo sigue reglas de edición y validación definidas; antes de delegar faltan las respuestas exactas de API y el uso de los permisos de T02. No decide reglas de dinero ni modifica permisos.
**Condición de lanzamiento:** T01 y T02 integradas y contrato revisado; el coordinador delimita archivos antes de delegar.

**Fase:** paralela O1 · **Dueño:** subagente · **Agente:** general
**Rama sugerida:** `feat/t03-menu` · **Worktree:** `~/projects/mesas-wt/03-menu`
**SHA base:** `main` tras T01 y T02 (el integrador lo indica al asignar)
**Depende de:** 01, 02 · **Puerto asignado:** 5183

## Objetivo

Administrar el menú por local: categorías, productos, precios en CLP y activación/desactivación,
con una pantalla de consulta rápida que usarán las tareas 05 y 08.

## Qué hacer

1. API (admin) para categorías y productos:
   - `routes/api/menu/categories/**`: listar, crear, renombrar, reordenar, eliminar (eliminar una
     categoría con productos: se bloquea y se informa; no se borra en cascada silenciosa).
   - `routes/api/menu/products/**`: listar (con filtro por categoría y búsqueda por nombre),
     crear, editar (nombre, precio, categoría, activo), activar/desactivar, eliminar.
   - Validación con valibot: `name` no vacío y ≤ 80 caracteres; `price_clp` **entero ≥ 0**
     (rechazar flotantes y negativos); `category_id` válido del mismo local.
2. Endpoint de **lectura** del menú, sin escritura, para las pantallas operativas:
   `GET /api/menu/products?q=...&category=...` (solo productos activos salvo que se pida
   explícitamente `includeInactive=1` y el rol sea admin).
3. Pantalla admin de menú (`pages/admin/menu/**`): listado por categoría, edición en línea o en
   formulario modal, toggle activo/inactivo, búsqueda, precios en CLP con separador de miles
   (formato chileno, sin decimales).
4. Pantalla de consulta del menú (`pages/menu/**`) reutilizable por la tarea 05: búsqueda por
   nombre, filtro por categoría, toque para elegir cantidad.
5. Seed de ejemplo en `db/seed/menu.ts`: 4–6 categorías y ~20 productos con precios realistas en
   CLP. Es el archivo que la tarea 01 dejó como placeholder.
6. Aislamiento multi-local: toda consulta filtra por `venue_id` validado contra `staff`
   (helper de la tarea 02: `shared/rbac.ts` y el contexto de venue activo).

## Archivos permitidos

`routes/api/menu/**`, `shared/validation/menu.ts`, `pages/admin/menu/**`, `pages/menu/**`,
`src/features/menu/**`, `db/seed/menu.ts`, `tests/e2e/03-menu.spec.ts`.

## Archivos prohibidos

`db/schema.ts`, `db/migrations/**`, `db/seed.ts`, `package.json`, `vite.config.ts`, `env.ts`,
`wrangler.jsonc`, `.github/workflows/**`, `src/components/shell/**`, `pages/index.tsx`,
`playwright.config.ts`, `routes/api/auth/**`, `routes/api/venues/**`, `routes/api/staff/**`,
`routes/api/tables/**`, `routes/api/orders/**`, `routes/api/reports/**`, `shared/rbac.ts`,
`shared/money/**`.

**Nota:** puedes **leer** `shared/rbac.ts` (lo creó la tarea 02) y usar sus helpers, pero no
modificarlo. Si te falta algo, es una _solicitud de cambio_.

## Criterios de aceptación

- [ ] El admin puede crear, editar, activar/desactivar y eliminar productos y categorías.
- [ ] El mesero ve solo productos activos; el admin puede ver los inactivos.
- [ ] Un precio se guarda y se devuelve como **entero CLP** (ej.: 6900), nunca 6900.0 ni "6.900".
- [ ] La búsqueda por nombre ignora mayúsculas y acentos, y filtra por categoría.
- [ ] Un producto de otro local no es visible ni editable (verificado en servidor).
- [ ] Eliminar una categoría con productos se bloquea con un mensaje claro.
- [ ] Seed cargado: `vp env exec -- npx void db seed` deja el menú de ejemplo.
- [ ] UI en español, táctil, sin errores de consola.

## Tests que debe pasar

```bash
vp test     # unitarios de validación + casos de API
vp check
vp build
```

Casos mínimos: crear producto con precio válido; **precio decimal → error**; precio negativo →
error; nombre vacío → error; mesero intentando escribir → 403; producto de otro local → 404/403;
lectura del menú filtrada por local.

## Entrega

SHA + informe. Deja explícito el **contrato de la API de lectura del menú** (ruta, query params y
forma de la respuesta), porque la tarea 05 la consumirá sin poder tocar tus archivos.

## Riesgo conocido

Si el filtro por `venue_id` te obliga a tocar `shared/rbac.ts`, no lo hagas: la API de la tarea 02
debe exponer el local activo de forma que no tengas que duplicar esa lógica.
