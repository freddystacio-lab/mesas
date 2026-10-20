# 06 · division-propina-cierre

**Ejecutor:** `codex-xhigh` (división, propinas, pagos y cierre) → `free` (pantallas con contrato revisado).
**Motivo:** debe cuadrar cada peso, evitar pagos duplicados y cerrar solo cuentas pagadas; las pantallas presentan esas operaciones ya definidas.
**Separación previa al lanzamiento:** el coordinador debe fijar interfaces y archivos exclusivos de cada fase; nunca dos trabajadores simultáneos en esta tarjeta.

**Fase:** paralela O4 · **Dueño:** subagente · **Agente:** general (**razonamiento alto**)
**Rama sugerida:** `feat/t06-cierre` · **Worktree:** `~/projects/mesas-wt/06-cierre`
**SHA base:** `main` con T05 integrado (el integrador lo indica al asignar)
**Depende de:** 05 (y 01, 02) · **Puerto asignado:** 5186

## Objetivo

Dividir la cuenta, aplicar propina y registrar el pago para cerrarla. **No cobra de verdad**:
solo registra el medio de pago (efectivo, tarjeta, transferencia) y libera la mesa.

## Qué hacer

1. API (**archivos tuyos, exclusivos**):
   - `routes/api/orders/[id]/splits/**`: crear/actualizar/eliminar la división de una cuenta.
     `kind`: `igual` (N partes) o `por_producto` (asignación de ítems a partes, con cantidad
     fraccionaria).
   - `routes/api/orders/[id]/payments/**`: registrar un pago de una parte.
   - `routes/api/orders/[id]/close.ts`: cerrar la cuenta cuando todas las partes están pagadas.
2. **`shared/money/split.ts` (dueño único de este archivo)**: reúsa las funciones de
   `shared/money/totals.ts` (tarea 05); no dupliques la aritmética.
   - División en partes iguales: `base = floor(subtotal / N)`; `resto = subtotal − base × N`;
     el resto de 1 peso se reparte entre las primeras `resto` partes (determinista, suma exacta).
   - División por productos: prorrateo `precio × qty_asignada / qty_total` redondeado a entero,
     con ajuste del resto (1 peso) en la parte que aporta más, de modo que
     `Σ partes = subtotal` exacto.
   - Propina: por porcentaje (sugeridos 5/10/20%) o monto libre, calculada sobre el subtotal de la
     parte; redondeo a peso con regla fija y documentada.
   - Total de la cuenta = subtotal + propina; al cerrar, `Σ pagos = Σ (partes + propinas)`.
   - **Enteros CLP únicamente.** Cantidades fraccionarias en milésimas (misma convención que
     `totals.ts`: `qty_milli`).
3. Pantallas (`pages/orders/split/**`, `pages/orders/pay/**`):
   - Elegir "en partes iguales" (N, precargado con los comensales) o "por producto" (asignar cada
     ítem/cantidad a una parte, con sisa visible).
   - Propina: chips de 5/10/20% + campo de monto libre; se muestra el total a pagar de cada parte.
   - Cobro: elegir medio de pago, campo opcional de "nº de operación" para tarjeta/transferencia,
     **confirmación explícita antes de cobrar** (evita cobros accidentales en pantalla táctil).
   - Al cerrar: resumen con partes, propinas y medios de pago; la mesa queda libre.
4. Permisos: dividir/propinar/cobrar/cerrar es de `caja` y `admin`. Un `mesero` que intente → 403.
5. Idempotencia: el botón de cobro se deshabilita durante la escritura y el endpoint acepta un
   `requestId` para que un reintento no genere dos pagos.
6. Al cerrar, la cuenta queda inmutable (salvo que se reabra explícitamente en el futuro).

## Archivos permitidos

`routes/api/orders/[id]/splits/**`, `routes/api/orders/[id]/payments/**`,
`routes/api/orders/[id]/close.ts`, `shared/money/split.ts`, `shared/validation/payments.ts`,
`pages/orders/split/**`, `pages/orders/pay/**`, `src/features/payments/**`,
`tests/e2e/06-cierre.spec.ts`.

## Archivos prohibidos

`db/schema.ts`, `db/migrations/**`, `db/seed.ts`, `package.json`, `vite.config.ts`, `env.ts`,
`wrangler.jsonc`, `.github/workflows/**`, `src/components/shell/**`, `pages/index.tsx`,
`playwright.config.ts`, `routes/api/auth/**`, `routes/api/venues/**`, `routes/api/staff/**`,
`routes/api/menu/**`, `routes/api/tables/**`, `routes/api/orders/index.ts`,
`routes/api/orders/[id]/index.ts`, `routes/api/orders/[id]/items/**`,
`routes/api/orders/[id]/bill-request.ts`, `routes/api/reports/**`, `shared/rbac.ts`,
`shared/money/totals.ts`, `shared/validation/orders.ts`, `shared/validation/order-items.ts`.

## Criterios de aceptación

- [ ] Dividir en N partes iguales: `Σ partes = subtotal` **exacto**, al peso.
- [ ] Dividir por producto: cada ítem asignado una sola vez (cantidades fraccionarias permitidas) y
      `Σ partes = subtotal` exacto.
- [ ] La propina por porcentaje se calcula sobre el subtotal de la parte y redondea a peso.
- [ ] La propina de monto libre se acepta tal cual.
- [ ] Cada pago registra medio de pago y propina, con usuario y fecha.
- [ ] El cierre queda bloqueado si alguna parte no está pagada; el error lo dice claro.
- [ ] Al cerrar, la mesa queda libre y el mapa (tarea 04) lo refleja.
- [ ] Un `mesero` no puede dividir ni cobrar (403 en la API, no solo en la UI).
- [ ] Doble toque en "cobrar" **no** genera dos pagos.
- [ ] La cuenta cerrada no se puede modificar.

## Tests que debe pasar

```bash
vp test
vp check
vp build
```

Unitarios de `split.ts` (obligatorios y exhaustivos):

- división en 2, 3, 5 y 10 partes con subtotales **impares** (p. ej. 10.000 en 3 → 3.334/3.333/3.333):
  suma exacta y diferencia ≤ 1 peso por parte;
- división por producto con 1 ítem de cantidad 3 asignado 1/3 y 2/3 → suma exacta;
- un ítem asignado a dos partes a la vez → error;
- propina 5/10/20% sobre base fraccionaria → redondeo esperado, fijo y documentado;
- propina de monto libre mayor que el subtotal → **decisión explícita**: o se rechaza (recomendado)
  o se permite con aviso; documéntalo y testéalo;
- cierre con parte impagada → error; cierre completo → OK y cuenta inmutable;
- idempotencia: mismo `requestId` no duplica el pago.

API: mesero intentando cobrar → 403; cuenta de otro local → 403/404; medio de pago inválido → error.

## Entrega

SHA + informe con: las **reglas de redondeo exactas** que implementaste (para que la tarea 07
sume propinas igual), el contrato de `payments` y la decisión sobre propina mayor que el subtotal.

## Riesgo conocido

Es la tarea con más lógica de negocio y la que más errores de redondeo concentra. Añade tests de
"propiedad" (suma exacta) y no solo de casos concretos: si alguna implementación "cuadra" los
totales ajustando a mano un número, eso es una señal de alarma.
