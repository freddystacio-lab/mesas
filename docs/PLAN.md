# Plan — Sistema de cuentas de mesas (restaurante)

Estado: **propuesta para aprobación**. No se ha escrito código del proyecto.
Fecha: 2026-10-20 · Documento en modo plan, previo al kickoff formal (`README.md`, `AGENTS.md`, `docs/`).

---

## 1. Resumen ejecutivo

App web táctil para que el personal de un restaurante tome pedidos, divida cuentas, registre
pagos (sin cobrar de verdad) y vea el resumen del día. Corre en celulares y tablets dentro
del local, con **varios locales** en una misma instalación. Datos en la nube (Cloudflare),
moneda **pesos chilenos (CLP, sin decimales)**.

Stack elegido: **Vite+ (`vp`) + Void (Hono + Drizzle + Better Auth) + Cloudflare Workers/D1 en cuenta propia.**

---

## 2. Hechos verificados en el entorno

Verificados leyendo el entorno y la documentación instalada (`node_modules/void/skills/void/docs/`):

| Hecho                                                                                                                                                                                  | Fuente                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `vp v1.3.0` instalado; `vp env` entrega Node **24.22.0** (el Node global del sistema es v22.23.3 → hay que anteponer `vp env exec --` a comandos que usen el Node global)              | `vp --version`                                          |
| `void 0.10.13` disponible como devDependency; usado como referencia en `~/projects/void-demo`                                                                                          | `~/projects/void-demo/package.json`                     |
| Void da de entrada: routing por archivos (`routes/`), Pages (React/Vue/Svelte/Solid), Drizzle + D1, Better Auth (`void/auth`), valibot, SSE (`void/sse`) y fanout `void/live`          | `docs/guide/quickstart.md`                              |
| **`void/live` está respaldado por Durable Objects**, y el backend de Cloudflare propio **no soporta rutas WebSocket/DO**; además una cuenta Workers _Free_ rechaza crear namespaces DO | `docs/guide/live.md`, `docs/integrations/cloudflare.md` |
| El deploy a Cloudflare propio (`void deploy --platform cloudflare`) **exige** migraciones versionadas que produzcan el esquema de Better Auth; si no, falla cerrado                    | `docs/integrations/cloudflare.md`                       |
| En ese backend, **todos** los `.env*` (incluido `.env.local`) se publican como vars en texto plano; los secretos van con `void secret put`                                             | `docs/integrations/cloudflare.md`                       |
| Ese backend **no** soporta SSR de frameworks, SPA/SSG, Postgres con auth, ni `--skip-build`                                                                                            | `docs/integrations/cloudflare.md`                       |
| Con Postgres + auth no hay soporte en backend propio → la base debe ser **D1/SQLite**                                                                                                  | misma fuente                                            |

**Inferencias (no verificadas en runtime):** la sincronización entre dispositivos se hará por
polling corto en v1, porque el fanout en vivo exigiría DO (plan Workers de pago o backend gestionado de Void).
A confirmar en F7 si el proyecto crece.

---

## 3. Decisiones ya tomadas por el usuario

1. **Un equipo por mesero** → login con email + contraseña, sin desbloqueo por PIN. (Simplifica auth y seguridad.)
2. **Internet estable en el local** → app en la nube, sin cola offline en v1.
3. **Varios locales en una misma app** → modelo multi-tenant por `venue_id`.

---

## 4. Producto

### Resultado esperado

Un mesero abre la cuenta de una mesa, agrega productos del menú, ve el total al instante;
caja divide, aplica propina, registra el medio de pago y cierra; el administrador administra
menú y usuarios; todos ven el resumen del día.

### Usuarios

| Rol           | Contexto                                                          |
| ------------- | ----------------------------------------------------------------- |
| Mesero        | Toma pedidos, ve mesas, pide la cuenta                            |
| Caja          | Cierra cuentas, cobra (registra), ve resumen del día              |
| Administrador | Administra menú, usuarios, roles, mesas y configuración del local |

### Problema que resuelve

Hoy el control de cuentas depende de papel o de memoria: errores de suma, propinas mal
registradas, reportes del día imposibles de reconstruir. La app centraliza el estado de cada
mesa y deja un registro auditable de cada venta.

### Funciones indispensables (v1)

1. Mapa de mesas con estado: **libre / ocupada / pidiendo la cuenta**.
2. Apertura de cuenta en una mesa + ítems del menú con **cantidad y notas**.
3. Total en vivo; edición y eliminación de ítems.
4. **División de cuenta**: en partes iguales o por productos.
5. **Propina**: por porcentaje (sugeridos 5/10/20%) o monto libre.
6. **Cierre** registrando medio de pago: efectivo, tarjeta, transferencia. **Sin cobro real, sin pasarela.**
7. **Administración de menú**: productos, precios, categorías (por local).
8. **Usuarios con roles**, asociados a un local.
9. **Resumen del día**: ventas, propinas, mesas atendidas (+ desglose por medio de pago y categoría).

### No objetivos (v1)

Cobrar de verdad, integrar transbank/otra pasarela, imprimir comandas o boletas, inventario,
reservas, caja con arqueo de turno, descuentos/promociones, menú para clientes por QR,
app nativa iOS/Android, multi-moneda, operate fuera de Chile.

### Restricciones

- Debe ser usable con dedos (botones ≥ 44 px, alto contraste, pocos toques por acción).
- Dinero en enteros, sin flotantes, sin redondeos ambiguos.
- Un local = datos aislados: ninguna consulta cruza `venue_id` sin verificación en servidor.
- Sin secretos en el repo ni en `.env*` publicados.

### Criterio de éxito

En el local, un mesero y una caja completan el flujo abierto→pedido→dividir→propina→pago→cierre
en menos de 2 minutos por mesa, con el total cuadrando al peso y el resumen del día cuadrando
contra el detalle, en al menos 3 locales con usuarios distintos.

---

## 5. Alcance: qué entra en v1 y qué queda para después

### V1 (entra)

- Multi-local con selector de local y aislamiento de datos.
- Auth email/contraseña (Better Auth) + roles por local (`mesero`, `caja`, `admin`).
- Mapa de mesas táctil por zonas, estados en vivo.
- Cuenta por mesa: ítems, cantidades, notas, total en vivo.
- División en partes iguales y por productos, con reparto exacto al peso.
- Propina por porcentaje o monto libre.
- Cierre con medio de pago (efectivo / tarjeta / transferencia), sin cobro real.
- Menú por local: categorías, productos, precios en CLP, activar/desactivar.
- Resumen del día con corte configurable (por defecto 00:00 hora Santiago).
- PWA instalable (pantalla de inicio, icono) — sin modo offline.
- CI en verde, tests de la lógica de dinero y de permisos, verificación visual en móvil y tablet.

### V2 / posterior (NO entra)

- Cola sin conexión / modo offline real.
- Cobro real o integración con pasarela de pagos.
- Impresión de comandas y boletas (impresora térmica) y boleta electrónica.
- Inventario y control de insumos.
- Reservas, turnos y lista de espera.
- Caja con apertura/cierre de turno y arqueo.
- Pagos mixtos en una misma cuenta (varias formas de pago en un solo cierre).
- Descuentos, promociones y combos.
- Menú para clientes por QR.
- Reportes históricos por rango de fechas, exportación CSV, comparativas.
- Impresión de notas de cocina / comandas separadas por cocina.
- Multi-currency, multi-idioma.
- Perfil de personal (RRHH).

---

## 6. Stack: alternativas y elección

### A. Vite+ + Void + Cloudflare propio — **RECOMENDADA**

- Un solo objetivo de despliegue: Worker + D1 en la cuenta de Cloudflare del usuario.
- Trae routing (Hono), Drizzle/D1, auth (Better Auth), validación (valibot) y deploy verificado.
- El backend propio exige migraciones de auth versionadas: costo único, controlado en el repo.
- Costo: plan Workers/D1 (el nivel gratuito cubre de sobra un local pequeño).
- **Límite asumido:** sin fanout en vivo (DO) → polling para sincronizar dispositivos.

### B. SPA en Vite+ + backend propio en un servidor dentro del local

- Ventaja: funciona sin internet y los datos quedan en el local.
- Costos: mantener hardware, red y actualizaciones del restaurante; sin auth/D1integrados.
- Se descarta porque el usuario declaró internet estable y pidió la stack por defecto.

### C. Firebase / Supabase

- Auth y realtime maduros, pero rompe el estándar de stack del proyecto, agrega proveedor
  y costo variable, y no sigue el flujo Vite+ + Void ya validado.

**Elegida: A.**

**Modelo de IA recomendado (categoría):** _equilibrado_ (p. ej. `opencode/gpt-6.1-sol` con
razonamiento medio) para el grueso del desarrollo; _máxima capacidad_ (mismo modelo, esfuerzo
alto) para tres momentos concretos: diseño multi-local + RBAC, matemática de dinero y
revisión de seguridad previa al deploy; _eficiente_ solo para tareas mecánicas (borradores,
renombres). La calidad comparativa de esos modelos no está verificada por mí: es una recomendación.

---

## 7. Arquitectura y stack de datos

```
App (React, Pages de Void)  ──HTTP JSON──>  routes/api/*  ──>  Drizzle ──>  D1 (SQLite)
       │                                                        │
       └── polling 3 s + refetch al guardar ────────────────────┘
```

- **Base:** D1 (SQLite) en Cloudflare — obligatorio por la restricción del backend propio (Postgres + auth no tiene soporte ahí).
- **Deploy:** `void deploy --platform cloudflare` (con `--provision` solo la primera vez).
- **Auth:** Better Auth vía `void/auth` (`requireAuth`) + tabla propia `staff` para roles y local.
  _Recomendación:_ no depender del plugin de roles de Better Auth; guardar el rol en `staff`.
  _A verificar en F2:_ qué campos expone `AuthUser` y cómo se enlaza con el usuario propio.
- **Variables de entorno:** declaradas en `env.ts` con `defineEnv`; secretos reales con
  `void secret put` (nunca en `.env*`, porque ese backend los publica en texto plano).
- **Validación:** valibot en toda ruta y formulario.

### Estructura de carpetas propuesta

```
~/projects/mesas/
├── README.md                     # entrada portable
├── AGENTS.md                     # reglas estables del proyecto
├── docs/{PROJECT_CONTEXT.md,SESSION_HANDOFF.md}
├── env.ts                        # defineEnv
├── vite.config.ts                # voidPlugin, typeAware, typeCheck, test (vitest)
├── wrangler.jsonc                # account_id + binding D1
├── db/
│   ├── schema.ts                 # tablas (fuente de verdad)
│   └── migrations/               # SQL versionado (incluye esquema Better Auth)
├── routes/api/
│   ├── auth/ venues/ tables/ menu/ orders/ items/ splits/ payments/ reports/
├── pages/ o src/                 # UI React
├── shared/
│   ├── money.ts                  # totales, división, propina (enteros)
│   ├── rbac.ts                   # permisos por rol
│   └── validation/               # schemas valibot
└── .github/workflows/ci.yml
```

---

## 8. Modelo de datos (borrador)

| Tabla              | Campos clave                                                                                                                                  | Notas                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `venues`           | `id`, `name`, `created_at`                                                                                                                    | un local                                                                                                           |
| `staff`            | `user_id`, `venue_id`, `role`                                                                                                                 | role: `mesero`\|`caja`\|`admin`; único (user, venue); una persona puede tener roles distintos en locales distintos |
| `tables`           | `id`, `venue_id`, `label`, `zone`, `seats`, `active`                                                                                          | zonas: terraza, salón, barra                                                                                       |
| `categories`       | `id`, `venue_id`, `name`, `sort_order`                                                                                                        |                                                                                                                    |
| `products`         | `id`, `venue_id`, `category_id`, `name`, `price_clp`, `active`, `sort_order`                                                                  | precio en CLP entero                                                                                               |
| `orders` (cuentas) | `id`, `venue_id`, `table_id`, `status`, `guests_count`, `bill_requested_at`, `opened_by`, `opened_at`, `closed_at`, `closed_by`, `updated_at` | `status`: `abierta`\|`cerrada`; una sola cuenta abierta por mesa                                                   |
| `order_items`      | `id`, `order_id`, `product_id`, `product_name`, `unit_price_clp`, `qty`, `notes`, `created_at`                                                | **snapshot** de nombre y precio al agregar (el menú puede cambiar después y el histórico no)                       |
| `splits`           | `id`, `order_id`, `kind` (`igual`\|`por_producto`), `parts`, `subtotal_clp`, `tip_clp`, `status`                                              |                                                                                                                    |
| `split_items`      | `split_id`, `order_item_id`, `qty`                                                                                                            | asignación por producto, `qty` fraccionaria permitida (p. ej. 0.5)                                                 |
| `payments`         | `id`, `order_id`, `split_id`, `method`, `amount_clp`, `tip_clp`, `reference`, `user_id`, `paid_at`                                            | `method`: `efectivo`\|`tarjeta`\|`transferencia`; `reference` opcional (nº de operación)                           |

**Estado de mesa:** derivado, no columna redundante — `libre` = sin orden abierta;
`ocupada` = orden abierta sin `bill_requested_at`; `pidiendo la cuenta` = orden abierta con `bill_requested_at`.

### Reglas de dinero (todas en enteros, CLP)

- `subtotal = Σ (unit_price_clp × qty)`.
- **Precios de menú incluyen IVA** (decisión por defecto, revisar con el usuario; no hay desglose de impuestos en v1).
- **División en partes iguales:** `base = floor(subtotal / N)`; `resto = subtotal − base×N`; el resto de 1 peso se reparte entre las primeras `resto` partes (determinista, suma exacta).
- **División por productos:** prorrateo `precio × qty_asignada / qty_total` redondeado a entero, con ajuste del resto (1 peso) en la parte que aporta más, de modo que `Σ partes = subtotal` exacto.
- **Propina:** por porcentaje sobre el subtotal de la porción (redondeo a peso) o monto libre; la propina se registra por pago.
- **Total de la cuenta = subtotal + propina.** Al cerrar, `Σ pagos = Σ (partes + propinas)`.
- Prohibido `float` en dinero: solo enteros y aritmética entera en `shared/money.ts`.

---

## 9. Permisos por rol

| Capacidad                             |     mesero     |      caja      |     admin      |
| ------------------------------------- | :------------: | :------------: | :------------: |
| Ver mapa de mesas                     |       ✔        |       ✔        |       ✔        |
| Abrir cuenta / agregar y editar ítems |       ✔        |       ✔        |       ✔        |
| Marcar "pide la cuenta"               |       ✔        |       ✔        |       ✔        |
| Dividir y registrar propina           |       ✖        |       ✔        |       ✔        |
| Cerrar cuenta / registrar pago        |       ✖        |       ✔        |       ✔        |
| Ver resumen del día                   |       ✖        |       ✔        |       ✔        |
| Administrar menú                      |       ✖        |       ✖        |       ✔        |
| Administrar usuarios, roles, mesas    |       ✖        |       ✖        |       ✔        |
| Cambiar de local                      | solo los suyos | solo los suyos | solo los suyos |

El aislamiento por local se verifica **en servidor** en cada endpoint (el `venue_id` del cliente
nunca se usa sin contrastar contra `staff`).

---

## 10. UX por pantalla

1. **Login** → email + contraseña. Si el usuario pertenece a un solo local, entra directo; si a varios, elige local.
2. **Mapa de mesas**: grilla por zonas; cada mesa muestra estado, monto en curso y comensales; toque → cuenta.
3. **Cuenta de la mesa**: productos del menú (búsqueda por nombre, categorías), cantidad, notas; carrito lateral con total en vivo; acciones: "pedir la cuenta" (mesero), "dividir", "cerrar".
4. **Dividir**: elegir "en partes iguales" (N) o "por producto" (asignar ítems a partes); previsualización de montos; definir propina por porcentaje o monto.
5. **Cobrar**: elegir medio de pago, confirmar, imprimir/mostrar resumen y liberar mesa.
6. **Menú (admin)**: categorías y productos, precio en CLP, activar/desactivar.
7. **Resumen del día**: ventas, propinas, mesas atendidas, por medio de pago, por categoría, con corte de día.

Táctil: botones ≥ 44 px, confirmación antes de cobrar, mensajes de error claros, sin estados ambiguos.

---

## 11. Plan por etapas

Cada etapa termina con `vp check`, `vp test` y `vp build` en verde.

### F0 — Aprobación (este documento)

- Criterio: plan aprobado, supuestos de la sección 14 confirmados, nombre/carpeta acordados.

### F1 — Andamiaje e infraestructura

- `vp env pin 24`; `npm i -D void`; `npx void init` (D1 + React + Vite+). **`void init` es interactivo**: si el agente no puede responder los prompts, lo ejecuta el usuario en la carpeta y se sigue.
- `.gitignore` completo (`node_modules`, `dist`, `.void`, `.wrangler`, `.env*` salvo `.env.example`, `.dev.vars*`).
- `env.ts` con `defineEnv`; `.env.example` solo con nombres y valores ficticios.
- `vite.config.ts` con `lint.options.typeAware` y `typeCheck`; hooks con `vp config` + bloque `staged` con `vp check --fix`.
- `.github/workflows/ci.yml`: `voidzero-dev/setup-vp@v1` (Node 24 + cache), `vp install`, `npx void prepare`, `vp check`, `vp test`, `vp build`, `permissions: contents: read`.
- Repo privado en GitHub (`gh repo create ... --private --source=. --push`) **solo con autorización explícita**.
- Criterio de aceptación: CI en verde en el primer push; `vp dev` levanta la app.

### F2 — Identidad, roles y locales

- Better Auth email/password; tablas `venues`, `staff`, `tables`; seed de local + admin inicial.
- Selector de local; middleware de sesión y de rol en el servidor.
- Tests: login válido/inválido, sin sesión, rol insuficiente, aislamiento entre locales.
- Criterio: tres locales con usuarios distintos; un mesero no entra a las funciones de caja/admin.

### F3 — Menú

- CRUD de categorías y productos por local (admin), búsqueda, precios en CLP, activar/desactivar, seed de ejemplo.
- Tests de validación (precio entero ≥ 0, nombre obligatorio, categoría válida).
- Criterio: el admin edita el menú y el mesero ve los cambios en su dispositivo.

### F4 — Mapa de mesas y cuenta

- Vista de mesas por zonas con estados; abrir cuenta; agregar ítems con cantidad y notas; total en vivo; editar/eliminar ítems; marca "pide la cuenta".
- Polling 3 s + refetch al guardar y al volver a primer plano.
- Tests: lógica de totales, transiciones de estado, validación de ítems.
- Criterio: dos dispositivos muestran el mismo estado de mesa en ≤ 5 s.

### F5 — División, propina y cierre

- División igual / por producto con reparto exacto; propina 5/10/20% o monto libre; registro de medio de pago; cierre y liberación de mesa.
- Tests unitarios exhaustivos de `shared/money.ts`: N=1,2,3,10 con resto; división por producto con qty fraccionaria; propina; cuadre final exacto.
- Criterio: `Σ partes = subtotal` y `Σ pagos = total` al peso, siempre.

### F6 — Resumen del día

- Ventas, propinas, mesas atendidas, por medio de pago, por categoría; filtro por local y fecha/corte.
- Tests: cifras del resumen contra el detalle de órdenes del período.
- Criterio: el resumen cuadra con la suma de las cuentas cerradas del día.

### F7 — Calidad, PWA y primer despliegue

- PWA instalable (manifest, iconos), aviso de conexión, pulido táctil, revisión visual en móvil (390×844) y tablet (820×1180) con capturas nuevas.
- Playwright sobre los flujos críticos (mapa → cuenta → dividir → cobrar).
- `docs/` completos (README, AGENTS, PROJECT_CONTEXT, SESSION_HANDOFF).
- Primer deploy a Cloudflare **solo con autorización**: `npx void deploy --platform cloudflare --provision` (una vez), migraciones de auth versionadas incluidas, secretos con `void secret put`.
- Criterio: URL abierta, consola limpia, sin requests fallidos, login y flujo completo verificados en el deploy.

### F8 — Cierre de la primera versión

- Verificación manual con 2-3 dispositivos reales, red intermitente simulada, cambio de usuario, corte de día.
- Informe de lo verificado, lo omitido y lo pendiente.

---

## 12. Riesgos

| Riesgo                                                   | Impacto                     | Mitigación                                                                                                             |
| -------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Caída de internet                                        | No se toman pedidos         | Aceptado por decisión del usuario (internet estable); avisos claros, reintentos, no perder lo escrito en el formulario |
| Dos meseros agregan ítems a la vez                       | Ítems duplicados o perdidos | Refetch tras cada escritura + deduplicación por `request id` + estado "actualizado por otro dispositivo"               |
| Secretos publicados en texto plano por el backend propio | Fuga de credenciales        | `void secret put`, `.gitignore` de `.env*`, revisión del diff antes de cada commit, gate de deploy                     |
| Auth en backend propio sin migraciones                   | El deploy falla cerrado     | `void db generate` incluyendo el esquema de Better Auth, versionado y verificado antes del primer deploy               |
| Roles de Better Auth no disponibles                      | RBAC incompleto             | Tabla `staff` propia (recomendación), verificado en F2                                                                 |
| Fuga de datos entre locales                              | Incidente de privacidad     | `venue_id` obligatorio y validado en servidor en cada endpoint + tests de aislamiento                                  |
| Aritmética de dinero con flotantes                       | Totales que no cuadran      | Solo enteros; `shared/money.ts` con tests de redondeo                                                                  |
| Límites del plan gratuito de Cloudflare                  | Cortes si el uso crece      | Un local pequeño está muy por debajo; revisar al crecer el número de locales                                           |
| Interfaz incómoda con dedos                              | Uso lento, errores          | Targets ≥ 44 px, confirmación antes de cobrar, revisión con capturas reales                                            |
| Doble toque en "cobrar"                                  | Cobro duplicado             | Botón deshabilitado durante la escritura + idempotencia por `request id`                                               |

---

## 13. Verificaciones (proporcionales por etapa)

- **Unitarias:** `shared/money.ts` (totales, división, propina, cuadre), `shared/rbac.ts`.
- **API:** por cada ruta nueva → caso feliz, entrada inválida (valibot), sin sesión, rol insuficiente, `venue_id` ajeno.
- **UI:** Playwright en viewport móvil y tablet sobre los flujos críticos; capturas nuevas en cada revisión de diseño.
- **Build:** `vp check`, `vp test`, `vp build` verdes antes de cerrar cada etapa.
- **Manual:** dos dispositivos, red intermitente, cambio de usuario, corte de día.
- **Prohibido declarar aprobada** una verificación omitida, fallida o bloqueada: se informa tal cual.

---

## 14. Decisiones pendientes y supuestos por defecto

| #   | Supuesto por defecto                                                                                 | Estado        |
| --- | ---------------------------------------------------------------------------------------------------- | ------------- |
| 1   | Nombre y carpeta: `~/projects/mesas`, repo privado `mesas`                                           | por confirmar |
| 2   | Precios de menú **con IVA incluido**, sin desglose en v1                                             | por confirmar |
| 3   | Corte de día 00:00 hora Santiago, configurable después                                               | por defecto   |
| 4   | Cada local tiene **su propio menú** (no catálogo compartido de cadena)                               | por defecto   |
| 5   | **Una sola cuenta abierta por mesa**; si el cliente sigue consumiendo tras cerrar, se abre una nueva | por defecto   |
| 6   | Propina sugerida 5% / 10% / 20% + monto libre                                                        | por defecto   |
| 7   | Sin impresión de comandas ni boletas en v1                                                           | por defecto   |
| 8   | Un usuario puede tener roles distintos en locales distintos                                          | por defecto   |
| 9   | El número de comensales se registra al abrir la cuenta (define el "partir en N" por defecto)         | por defecto   |
| 10  | El mesero puede editar ítems mientras no haya pagos; con pagos, la cuenta está cerrada               | por defecto   |

Pendientes que **no** bloquean el inicio pero se pueden resolver en F1/F2:
carpetas de locales → un solo `venue` "Sucursal" de ejemplo en el seed;
modo de ingreso del admin inicial → usuario admin creado por seed y cambio de contraseña en el primer login.

---

## 15. Siguiente paso

Aprobación de este plan → crear `~/projects/mesas` y arrancar **F1** (andamiaje, CI, repo privado),
que requiere autorización explícita para el push y la creación del repositorio.

> **Autorización registrada (2026-10-20, usuario):** Creating `~/projects/mesas`, running `git init`,
> creating the **private** GitHub repo `mesas` and the initial `push` to `main` are **authorized**.
> This does **not** authorize subsequent pushes, PRs, merges, deploys, or any change to repo visibility
> — those still require explicit authorization each time.

---

## 16. Descomposición en tareas delegables

El plan se descompuso en 10 tareas con reparto de propiedad de archivos, ramas y worktrees:
`docs/tasks/README.md` (índice + reglas comunes) y `docs/tasks/NN-nombre.md` (una por tarea).
Fases: base secuencial (00 andamiaje, 01 esquema) a cargo del integrador → ondas paralelas
(02–08) → 09 integración y verificación.
