# 05 · cuenta-items

**Ejecutor:** `codex-xhigh` (totales y escrituras de cuenta) → `free` (pantalla con contrato revisado).
**Motivo:** cantidades fraccionarias, redondeos, precios históricos y bloqueo tras pagos pueden alterar lo que se cobra; la pantalla consume los resultados del núcleo.
**Separación previa al lanzamiento:** el coordinador debe fijar interfaces y archivos exclusivos de cada fase; nunca dos trabajadores simultáneos en esta tarjeta.

**Fase:** paralela O3 · **Dueño:** subagente · **Agente:** general (**razonamiento alto**)
**Rama sugerida:** `feat/t05-cuenta` · **Worktree:** `~/projects/mesas-wt/05-cuenta`
**SHA base:** `main` con T02–T04 integrados (el integrador lo indica al asignar)
**Depende de:** 02, 03, 04 · **Puerto asignado:** 5185

## Objetivo

La cuenta de una mesa: agregar productos del menú con cantidad y notas, ver el total en vivo,
editar y eliminar ítems, y marcar "pidiendo la cuenta".

## Qué hacer

1. API de la cuenta (**archivos tuyos, exclusivos**):
   - `routes/api/orders/[id]/index.ts`: `GET` detalle de la cuenta (mesa, ítems, subtotal,
     total, estado, comensales) y `PATCH` (comensales, nota de la cuenta).
   - `routes/api/orders/[id]/items/**`: `POST` agregar ítem, `PATCH` cantidad/notas de un ítem,
     `DELETE` quitar ítem.
   - `routes/api/orders/[id]/bill-request.ts`: marcar / desmarcar "pidiendo la cuenta".
2. **Snapshot del producto al agregar**: al guardar un ítem se guardan `product_name` y
   `unit_price_clp` con el valor **vigente en ese momento** (aunque después cambie el menú, el
   histórico y el reporte no se alteran). Si el precio del menú cambió desde que el producto se
   agregó, muestra la diferencia en un aviso (sin bloquear el cierre).
3. **`shared/money/totals.ts` (dueño único de este archivo)**: aritmética **entera** en CLP.
   - `lineTotal(unitPrice, qty)`, `orderSubtotal(items)`, `orderTotal(items, tip)`.
   - Cantidades fraccionarias admitidas (0.5) con aritmética en enteros: guarda la cantidad como
     **milésimas** (`qty_milli`, p. ej. 500 = 0.5) para evitar flotantes. Nada de `float` en montos.
   - Nada de `Number` para montos: usa enteros y, cuando haga falta, redondeo explícito y
     documentado (`Math.round` solo en el redondeo a peso, con regla fija).
4. Pantalla de la cuenta (`pages/orders/account/**`): productos del menú (búsqueda y categorías,
   consume la API de lectura del menú de la tarea 03) + carrito lateral con **total en vivo**,
   cantidad editable, notas por ítem, y acciones: "pedir la cuenta" (mesero), "dividir" y
   "cerrar" (solo caja/admin; **en v1 esas acciones pueden aparecer deshabilitadas con la
   explicación, la lógica real es de la tarea 06**).
5. Polling/refetch del detalle de la cuenta (mismo patrón de 3 s que la tarea 04: reusa la
   constante si ya existe; si no, créala en tu propio archivo y dilo en el informe).
6. Reglas de negocio:
   - No se puede modificar una cuenta que ya tiene pagos (la tarea 06 la cerrará).
   - Solo mesero, caja y admin pueden tocar ítems; todos ven la cuenta.
   - Validación: cantidad > 0, nota ≤ 200 caracteres, producto del mismo local y activo.

## Archivos permitidos

`routes/api/orders/[id]/**`, `shared/money/totals.ts`, `shared/validation/orders.ts`
(solo tipos de ítems; si la tarea 04 ya creó el archivo, **extiende con un archivo nuevo**
`shared/validation/order-items.ts` en vez de editarlo), `pages/orders/account/**`,
`src/features/orders/**`, `tests/e2e/05-cuenta.spec.ts`.

## Archivos prohibidos

`db/schema.ts`, `db/migrations/**`, `db/seed.ts`, `package.json`, `vite.config.ts`, `env.ts`,
`wrangler.jsonc`, `.github/workflows/**`, `src/components/shell/**`, `pages/index.tsx`,
`playwright.config.ts`, `routes/api/auth/**`, `routes/api/venues/**`, `routes/api/staff/**`,
`routes/api/menu/**`, `routes/api/tables/**`, `routes/api/orders/index.ts`, `routes/api/reports/**`,
`shared/rbac.ts`, `shared/money/split.ts`.

**Conflicto previsible:** `shared/validation/orders.ts` lo crea la tarea 04 y tú lo necesitas.
Regla: crea `shared/validation/order-items.ts` y deja el archivo de la tarea 04 intacto.

## Criterios de aceptación

- [ ] Agregar un producto con cantidad y nota lo muestra en el carrito con su precio en CLP.
- [ ] El total en vivo coincide con la suma de los ítems, al peso, sin decimales.
- [ ] Cambiar el precio en el menú **no** altera el precio ya cargado en una cuenta abierta.
- [ ] Editar y eliminar ítems actualiza el total de inmediato.
- [ ] "Pidiendo la cuenta" cambia el estado de la mesa en el mapa (endpoint compatible con el
      contrato de la tarea 04).
- [ ] Una cuenta con pagos no se puede modificar (error claro, no corrupción).
- [ ] Cantidad fraccionaria (0.5) se calcula correctamente: `$3.450` con 0.5 → `$1.725` (o el
      redondeo definido en `totals.ts`, documentado y testeado).
- [ ] UI táctil en celular y tablet, sin desbordes, sin errores de consola.

## Tests que debe pasar

```bash
vp test
vp check
vp build
```

Obligatorios en `shared/money/totals.ts` (unitarios): cantidad entera; cantidad fraccionaria;
varios ítems; línea con cantidad 0 (rechazo); nota muy larga (rechazo); total de cuenta vacía
(0); consistencia subtotal + propina = total; **el total coincide con la suma de las líneas al
peso** (esta es la propiedad que la tarea 06 heredará).

API: agregar ítem válido; producto inexistente → error; producto de otro local → 403/404;
cuenta cerrada → error; cantidad ≤ 0 → error.

## Entrega

SHA + informe con el **contrato del detalle de cuenta** (JSON de ítems y totales) para la tarea 06,
y las reglas de redondeo que definiste en `totals.ts` (la tarea 06 debe usar exactamente esas
funciones, no duplicar aritmética).

## Riesgo conocido

La aritmética de dinero es la parte más frágil del sistema: cualquier `float` que se cuele
produce descuadres que el usuario notará de inmediato. Si duda entre dos reglas de redondeo,
documenta la elección en el informe y añade el caso de test.
