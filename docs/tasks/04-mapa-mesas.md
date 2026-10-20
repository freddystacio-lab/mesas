# 04 · mapa-mesas

**Ejecutor:** `codex-high` (completar contrato) → `free` (implementación).
**Motivo:** la grilla, el refresco y los endpoints siguen reglas conocidas. El contrato debe definir cómo abrir cuentas sin duplicados usando la restricción de T01 y los permisos de T02.
**Condición de lanzamiento:** contratos y restricción de cuenta única revisados; si requieren cambiar esquema o seguridad, esa parte corresponde a `codex-xhigh`, nunca al trabajador gratuito.

**Fase:** paralela O2 · **Dueño:** subagente · **Agente:** general
**Rama sugerida:** `feat/t04-mesas` · **Worktree:** `~/projects/mesas-wt/04-mesas`
**SHA base:** `main` tras T01 + T02 integrados (el integrador lo indica al asignar)
**Depende de:** 02 (y 01) · **Puerto asignado:** 5184

## Objetivo

La pantalla principal del restaurante: ver todas las mesas de un local con su estado en vivo
(libre / ocupada / pidiendo la cuenta) y abrir cuentas. Es la primera pantalla que ve el mesero.

## Qué hacer

1. API de mesas:
   - `routes/api/tables/**`: listar mesas del local activo con su estado y el resumen de la
     cuenta abierta (monto en curso, comensales, hora de apertura, quién la abrió).
     Endpoints de mantenimiento de mesas **solo para `admin`** (crear/editar/activar/desactivar
     mesa, zona, etiqueta, capacidad).
   - `routes/api/orders/index.ts` (**archivo tuyo, exclusivo**): `GET` listar cuentas del local
     (abiertas y cerradas del día) y `POST` abrir cuenta en una mesa.
2. **Estados derivados**, no columnas redundantes:
   - `libre` → no hay cuenta abierta en la mesa.
   - `ocupada` → cuenta abierta sin `bill_requested_at`.
   - `pidiendo la cuenta` → cuenta abierta con `bill_requested_at`.
     Nota: el estado "pidiendo la cuenta" lo marca el mesero (tarea 05) o este agente si incluye
     el endpoint de marca; **si lo incluye, deja claro en el informe el endpoint y el contrato**.
3. Validación al abrir cuenta: la mesa debe existir, estar activa y **no tener ya una cuenta
   abierta** (una sola cuenta activa por mesa, según el plan). Número de comensales ≥ 1 (default 2).
4. Pantalla de mapa (`pages/tables/**`): grilla por zonas (salón, terraza, barra), tarjeta por mesa
   con estado visible por color **y** por texto/ícono (no solo color), monto en curso y comensales.
   Toque en mesa libre → abrir cuenta; toque en mesa ocupada → ir a la cuenta (ruta de la tarea 05).
5. **Sincronización entre dispositivos por polling**: refresco cada 3 s de la lista de mesas,
   pausado cuando la pestaña está oculta y reanudado al volver a primer plano; refetch inmediato
   tras una acción propia. Documenta el intervalo en una constante con su nombre (no lo disperses
   en el código).
6. Seed de mesas de ejemplo en `db/seed/tables.ts` (crea el archivo si la tarea 01 no lo dejó):
   8–12 mesas en 3 zonas.
7. Estados de carga, vacío ("no hay mesas configuradas") y error de red visibles.

## Archivos permitidos

`routes/api/tables/**`, `routes/api/orders/index.ts`, `shared/validation/tables.ts`,
`shared/validation/orders.ts` (solo los tipos de creación de cuenta),
`pages/tables/**`, `src/features/tables/**`, `db/seed/tables.ts`, `tests/e2e/04-mesas.spec.ts`.

## Archivos prohibidos

`db/schema.ts`, `db/migrations/**`, `db/seed.ts`, `package.json`, `vite.config.ts`, `env.ts`,
`wrangler.jsonc`, `.github/workflows/**`, `src/components/shell/**`, `pages/index.tsx`,
`playwright.config.ts`, `routes/api/auth/**`, `routes/api/venues/**`, `routes/api/staff/**`,
`routes/api/menu/**`, `routes/api/orders/[id]/**`, `routes/api/reports/**`,
`shared/rbac.ts`, `shared/money/**`.

## Criterios de aceptación

- [ ] El mapa muestra todas las mesas del local con su estado correcto.
- [ ] Abrir cuenta en una mesa libre funciona; en una mesa ocupada se rechaza con mensaje claro.
- [ ] El estado se distingue sin depender del color (accesibilidad).
- [ ] Dos dispositivos que open la misma app ven el cambio de estado en ≤ 5 s (polling de 3 s).
- [ ] El polling se pausa con la pestaña oculta y se reanuda al volver.
- [ ] Ningún dato de otro local aparece en el mapa.
- [ ] La UI se ve bien en 390×844 (celular) y 820×1180 (tablet): sin scroll horizontal, sin
      desbordes, con objetivos táctiles ≥ 44 px.
- [ ] Sin errores de consola ni requests fallidos en la consola del navegador.

## Tests que debe pasar

```bash
vp test
vp check
vp build
```

Casos mínimos: listar mesas filtra por local; abrir cuenta en mesa libre → 201; abrir cuenta en
mesa ocupada → error de negocio; abrir cuenta en mesa de otro local → 403/404; comensales = 0 o
negativo → error.

Playwright (opcional en esta tarea, obligatorio en T08): `tests/e2e/04-mesas.spec.ts` cubriendo
listado y apertura de cuenta.

## Entrega

SHA + informe. **Contrato a comunicar:** forma del JSON de mesa (estado, monto en curso,
comensales) y del endpoint de apertura de cuenta, porque la tarea 05 construirá sobre ellos sin
poder tocar tus archivos.

## Riesgo conocido

El polling de 3 s contra una API con `venue_id` por consulta puede castigar los límites de D1 en
el plan gratuito si el número de locales crece: mide y anótalo en el informe (latencia típica de
la lista de mesas).
