# 04 · mapa-mesas

**Ejecutor:** coordinador GPT-6-Luna medium (contrato) → trabajador gratuito según `AGENT_POLICY`.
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

- Rama/worktree: `feat/t04-mesas` · `~/projects/mesas-wt/04-mesas`; SHA de entrega: `2aa1f9d`.
- Implementación: mapa, APIs, apertura atómica de cuentas, CLP entero, día de negocio, polling y fixtures.
- Contrato para T05: GET `/api/tables` → `{ tables: TableOverview[] }`; cada mesa incluye `id, label, zone, seats, active, state, openOrder`, y `openOrder` puede ser `null` o `{ id, guestsCount, amountClp, openedAt, openedByName }`. POST `/api/orders` recibe `{ tableId, guestsCount? }` y devuelve `{ order: OrderSummary }` con 201. GET `/api/orders` devuelve `{ businessDay, orders }`.
- Evidencia guardada en el worktree: `.tmp/check-final.log` (sin avisos), `.tmp/test-final.log` (54/54), `.tmp/build-final.log` (OK), `.tmp/playwright-t04.log` (6/6 móvil/escritorio).
- Revisión independiente: Google Gemini 3.5 Flash Lite, solo lectura; sin hallazgos altos ni bloqueantes en aislamiento, concurrencia, CLP, DST o polling.
- Riesgos abiertos: un ciclo de polling puede tardar hasta 3 s; errores de excepción pueden producir 500 con poco detalle; límites del plan gratuito D1 si crece el número de locales.
- Integrada localmente a main en `56dcfda`; push autorizado pero bloqueado por la herramienta, ver handoff.

## Riesgo conocido

El polling de 3 s contra una API con `venue_id` por consulta puede castigar los límites de D1 en
el plan gratuito si el número de locales crece: mide y anótalo en el informe (latencia típica de
la lista de mesas).

## Relevo

- De → a: GLM Zen → OpenRouter free → NVIDIA NIM → Kilo `kilo/kilo-auto/free`; cuotas agotadas o NIM sin respuesta · 2026-10-24.
- Hecho: WIP `27bd98f`/ `427d4a0`; entrega en `2aa1f9d`. Check, 54 tests, build y 6 E2E ya están aprobados en los logs indicados arriba.
- Revisión: Gemini 3.5 Flash recibió 429 (5/min); ping confirmó que seguía bloqueado, se cerró y se retomó en el mismo worktree con Gemini 3.5 Flash Lite. Sin hallazgos altos/bloqueantes.
- Pendiente: integrar T04 solo tras OK del usuario; no repetir suites sin cambio de código.
- Último error: Google 429 temporal de 5 solicitudes/minuto. La sesión bloqueada se cerró; el revisor finalizó con el modelo alternativo.
- Decisiones: mantener un dueño por worktree; usar Playwright instalado en Mesas, nunca una ruta de barber-shop.
- No repetir: check/test/build ni Playwright, respaldados por logs de las 15:28; revisión crítica ya realizada.
