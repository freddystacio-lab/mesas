# 07 · resumen-dia

**Ejecutor:** `codex-xhigh` (agregaciones monetarias y corte del día) → `free` (pantalla con contrato revisado).
**Motivo:** sumar ventas y propinas sin duplicarlas y asignarlas al día correcto afecta el cuadre de caja; la pantalla solo presenta cifras calculadas por el servidor.
**Separación previa al lanzamiento:** el coordinador debe fijar fórmulas, interfaces y archivos exclusivos de cada fase; nunca dos trabajadores simultáneos en esta tarjeta.

**Fase:** paralela O5 · **Dueño:** subagente · **Agente:** general
**Rama sugerida:** `feat/t07-resumen` · **Worktree:** `~/projects/mesas-wt/07-resumen`
**SHA base:** `main` con T06 integrado (el integrador lo indica al asignar)
**Depende de:** 06 (y 01, 02) · **Puerto asignado:** 5187

## Objetivo

El resumen del día: ventas, propinas, mesas atendidas y sus desgloses, filtrado por local y por
período. Es la pantalla que revisa la caja al cierre del turno.

## Qué hacer

1. API de reportes (`routes/api/reports/**`, archivos exclusivos de esta tarea):
   - `GET /api/reports/daily?date=YYYY-MM-DD` → ventas totales, propinas totales, total cobrado,
     mesas atendidas, cuentas cerradas,Ticket promedio, y desgloses por medio de pago y por
     categoría de producto.
   - Parámetro de fecha opcional (por defecto hoy). Corte de día: **00:00 hora de Santiago**
     (`America/Santiago`), con el concepto de "día de negocio" encapsulado en una función
     propia y testeada (no disperso en el SQL).
2. Cálculo de "mesas atendidas": cuentas cerradas en el período (un número distinto por cuenta,
   no por ítem). Define y documenta el criterio.
3. Pantalla (`pages/reports/**`): tarjetas con las cifras grandes (legibles a distancia, pesos
   chilenos sin decimales), desglose por medio de pago (efectivo/tarjeta/transferencia), por
   categoría y una lista de las cuentas cerradas del día (hora, mesa, total, propina, medio de
   pago, quién cobró).
4. Filtro de fecha (hoy / fecha anterior) y, si es simple, selector de rango corto.
5. Aislamiento multi-local: los reportes son **siempre** del local activo; validar contra `staff`.
6. Solo `caja` y `admin` pueden ver el resumen; `mesero` → 403.

## Archivos permitidos

`routes/api/reports/**`, `shared/validation/reports.ts`, `shared/reports/` (helpers de día de
negocio y agregación, si los necesitas), `pages/reports/**`, `src/features/reports/**`,
`tests/e2e/07-resumen.spec.ts`.

## Archivos prohibidos

`db/schema.ts`, `db/migrations/**`, `db/seed.ts`, `package.json`, `vite.config.ts`, `env.ts`,
`wrangler.jsonc`, `.github/workflows/**`, `src/components/shell/**`, `pages/index.tsx`,
`playwright.config.ts`, `routes/api/auth/**`, `routes/api/venues/**`, `routes/api/staff/**`,
`routes/api/menu/**`, `routes/api/tables/**`, `routes/api/orders/**`, `shared/rbac.ts`,
`shared/money/**`, `shared/validation/orders.ts`, `shared/validation/order-items.ts`,
`shared/validation/payments.ts`.

## Criterios de aceptación

- [ ] Las cifras del resumen **cuadran con el detalle**: la suma de las cuentas cerradas del día
      es igual a "ventas totales".
- [ ] Las propinas del resumen son igual a la suma de las propinas de los pagos del día.
- [ ] El desglose por medio de pago suma el total cobrado.
- [ ] El desglose por categoría suma las ventas (según los ítems con su precio histórico).
- [ ] "Mesas atendidas" está definido y es consistente con el detalle.
- [ ] El filtro de fecha cambia las cifras y el corte de día usa `America/Santiago`.
- [ ] Un mesero no ve el resumen (403).
- [ ] No hay datos de otros locales.
- [ ] Pantalla legible en celular y tablet, cifras sin decimales, formato CLP.

## Tests que debe pasar

```bash
vp test
vp check
vp build
```

Obligatorios: el resumen de un día con datos sembrados cuadra con la suma de las cuentas del día;
día sin ventas → 0 en todos los agregados (sin `null` ni `NaN`); cuenta abierta **no** cuenta
como venta del día; pago de una cuenta de ayer no aparece hoy; filtro por local (otro local →
vacío); mesero → 403.

Usa datos de prueba deterministas (insertados en la propia base local de test), no Clock.now()
dependiente: congela el reloj en los tests.

## Entrega

SHA + informe con la definición exacta de cada métrica del resumen (fórmula y criterio), para que
el integrador la documente y no haya ambigüedad con el usuario.

## Riesgo conocido

La agregación en SQL sobre D1 puede tener límites de complejidad si el día tiene muchas cuentas:
prefiere consultas agregadas en la base a traer filas al servidor. Si el número de locales crece,
mide y anota el costo en el informe.
