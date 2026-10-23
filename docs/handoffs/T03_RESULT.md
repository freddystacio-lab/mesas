# T03_RESULT · Informe de entrega

## Tarea: 03-menu-catalogo

- Rama: `feat/t03-menu` Worktree: `~/projects/mesas-wt/03-menu`
- SHA de código de esta corrección final: `5dc8147` (sobre `c64d783`; entrega anterior:
  `54ea559` y base `173468a` de contrato cerrado; base del trabajo: `b00d4a1`). Commits
  locales, sin push.
- Modelo ejecutor de esta corrección: `opencode/deepseek-v4.1-flash-free` (alternativa
  gratuita autorizada; sin MiniMax ni Codex). Solo código y fixtures sintéticos.
- Archivos tocados:
  - `routes/api/menu/_service.ts` (servicio compartido + acceso a datos)
  - `routes/api/menu/categories/index.ts`, `routes/api/menu/categories/[categoryId].ts`
  - `routes/api/menu/products/index.ts`, `routes/api/menu/products/[productId].ts`
  - `shared/validation/menu.ts` + `shared/validation/menu.test.ts`
  - `src/features/menu/api.ts`, `format.ts`, `styles/menu.css`
  - `src/features/menu/components/{CategoryList,ProductList,CreateForms}.tsx`
  - `pages/admin/menu/{index.tsx,index.server.ts}`, `pages/menu/{index.tsx,index.server.ts}`
  - `db/seed/menu.ts`, `tests/e2e/03-menu.spec.ts`
- Diff resumido:
  - API admin de categorías y productos completa (CRUD) con `X-Venue-Id` obligatorio
    verificado contra la sesión en el servidor: 400 falta encabezado, 409
    `VENUE_CONTEXT_CHANGED` si discorda, 404 ante categoría/producto ajeno al local, 403
    para roles sin `menu:manage` o con `includeInactive=1`.
  - Validación valibot estricta: `name` 1–80 recortado, `priceClp`/`sortOrder` enteros ≥ 0,
    entradas sin campos extra (`venueId`/`id` rechazados). Búsqueda normalizada en
    servidor (NFD + diacríticos + minúsculas) y listas ordenadas de forma determinista.
  - `/admin/menu` (requiere `menu:manage`): alta/renombrado/reordenado/eliminado de
    categorías (borrado bloqueado con 409 y mensaje claro), productos con precio CLP
    entero, edición en línea, activar/desactivar, ver inactivos, búsqueda client-side
    que ignora mayúsculas/acentos, precios con formato chileno `$6.900`.
  - `/menu` (consulta para T05/T08): solo activos, búsqueda server-side y filtro por
    categoría, cantidades solo en estado local de la pestaña, controles táctiles ≥ 44 px.
  - Seed sintético: 21 productos (1 inactivo "Moka"), 5 categorías, fixtures de
    aislamiento (local "Local B de ejemplo" con producto propio, admin `local-b`) y un
    mesero de ejemplo en el local principal.
  - E2E `tests/e2e/03-menu.spec.ts`: pantallas escritorio y móvil con capturas nuevas
    (`t03-admin-inicial|fin`, `t03-menu-inicial|busqueda`, en `.tmp/mesas-t03/`),
    consola limpia, respuestas 4xx/5xx inesperadas, overflow horizontal, navegación por
    teclado y caso de API con aislamiento, roles y limpieza por corrida.
- Pruebas ejecutadas y resultado:
  - `vp check` → **OK** (final: 119 archivos formateados; 0 avisos/errores de lint y tipos en 83)
  - `vp test` → **OK** (19 unitarios de contrato, 3 archivos)
  - `vp build` → **OK** (`built in 241ms`; después de los cambios de producción y antes del ajuste final solo de test)
  - `vp exec playwright test tests/e2e/03-menu.spec.ts --workers=1` bajo `flock` → **6/6 OK**
    (2 pantallas × escritorio/móvil + API). La corrida final está en
    `.tmp/t03-authfix-final-e2e.log`; check, test y build:
    `.tmp/t03-authfix-final-check.log`, `.tmp/t03-authfix-test.log` y
    `.tmp/t03-review-build.log`. Capturas en `.tmp/mesas-t03/`.
- Riesgos o supuestos que dejo abiertos:
  - El E2E corre con `--workers=1` a propósito: en paralelo, dos tests convierten a la
    vez la contraseña inicial del admin del seed y compiten entre sí (correo
    `admin@mesas.invalid` tiene una sola cuenta). No afecta al producto; es una limitación
    del fixture de datos sintéticos.
  - La primera corrida tras un `void db seed` crea la contraseña E2E del admin
    (`Mesas-E2E-Admin-2026!`) vía `/api/auth/change-password`; queda persistente en el
    D1 local del worktree. Es dato de ejemplo, jamás de producción.
  - `describeError` (T02) traduce `INVALID_INPUT` a un mensaje genérico; el borrado
    bloqueado de categoría se resuelve en la página admin (409 + mensaje del servidor),
    sin tocar `src/features/auth/**` (prohibido por la tarjeta).
- Decisiones pendientes que tomé: ninguna que cambie el contrato cerrado. Dos correcciones
  de calidad dentro del alcance: (a) `categoryName` en la lista/serialización de productos
  se resuelve con `innerJoin(categories)` (sin join, drizzle 400 "not part of the query");
  (b) la etiqueta "Inactivo" no se estira en la fila (`.mesas-tag` con `align-self:
  flex-start` en `menu.css`).
- Solicitudes de cambio a archivos ajenos: ninguna. `/login`/`/change-password` y el
  mensaje genérico de `INVALID_INPUT` funcionan como están.

## Corrección final de la sesión (2026-10-23)

La entrega anterior seguía siendo válida; el WIP recibido en esta ronda no era verificable:
duplicaba la precondición de local, la spec E2E tenía sintaxis inválida y texto corrupto, y
faltaban los checks de categoría restaurados abajo. Esta corrección reescribe esas piezas
dentro del alcance permitido y conserva las garantías de la revisión anterior.

1. **Una sola precondición.** `menuContext` valida usuario, pertenencia, local activo y
   `X-Venue-Id` (400 ausente/inválido, 409 `VENUE_CONTEXT_CHANGED` distinto);
   `requireMenuManager` la reutiliza y agrega `menu:manage`. Sin validaciones duplicadas.
2. **Productos con join real.** `listMenuProducts` filtra por local y categoría en SQL y
   obtiene `categoryName` con `innerJoin(categories)`; `findMenuProduct` sirve las respuestas
   de alta/edición. El WIP había perdido ese join al serializar.
3. **Escrituras atómicas.** POST de categorías/productos usa un solo `requireMenuManager`,
   `insert ... select` con guard de admin activo y `.returning()`; distingue 404 de
   categoría ajena/inexistente y 409 de revocación concurrente.
4. **Checks restaurados de la revisión previa.** GET con `category` ajena o inexistente
   responde 404 (no lista vacía) y PATCH de producto lleva el guard de categoría dentro del
   propio `UPDATE`, sin ventana de carrera de clave foránea. La E2E cubre ambos.
5. **UI móvil.** `head()` agrega `<meta viewport>` y `lang="es"` en `/admin/menu` y `/menu`
   (sin viewport, la emulación móvil usaba 980 px); `SessionBar` recibe `pending` y solo
   muestra «Saliendo…» al cerrar sesión; en móvil la barra de herramientas apila los campos
   sin el alto de 220 px que producía `flex-basis` en columna; los botones de cantidad miden
   46 px para que el redondeo subpíxel nunca baje de 44.
6. **E2E determinista.** Espera de hidratación, espera de la respuesta real de búsqueda,
   sondeo de resultados, capturas con `caret: "initial"` y descarte del 409 intencional.
   Cubre precios decimal/negativo/vacío, orden de categoría vacío/inválido, edición con
   precio vacío, borrado de categoría con productos, búsqueda `cafe` → `Café`, cantidades
   locales, roles, aislamiento entre locales, 404 de categoría y encabezado 400/409.

Verificación final (servidor del worktree, puerto 5183 `--strictPort`, `--workers=1`):

- `vp check` → **OK** (119 archivos formateados; 0 avisos, errores de lint o tipos en 83).
- `vp test` → **OK** (3 archivos, 19 tests).
- `vp build` → **OK** (`built in 383ms`) bajo `flock` de `~/.cache/herdr/pesado.lock`.
- `vp env exec -- npx void db seed` → **OK** (reinicia D1 local y aplica 2 migraciones).
- Playwright → **6/6** (móvil y escritorio: administración, consulta y contrato de API),
  log en `.tmp/t03-final-e2e.log`; check/test/build en `.tmp/t03-final-{check,test,build}.log`.
- Capturas nuevas: `.tmp/mesas-t03/t03-{admin-inicial,admin-final,menu-inicial,menu-busqueda,menu-final}-{movil,escritorio}.png`.

Riesgos abiertos:

- La E2E corre con `--workers=1`: dos pruebas cambiarían a la vez la contraseña inicial del
  único admin sintético.
- La primera corrida tras un seed deja la contraseña E2E `Mesas-E2E-Admin-2026!` en el D1
  local del worktree (dato de ejemplo, nunca de producción).
- La revisión independiente de este commit final sigue pendiente por cuota gratuita; la
  revisión anterior cubrió los hallazgos que este commit restaura y conserva.
- `/menu` ordena por `sortOrder`, nombre e id (contrato determinista), por lo que las
  categorías pueden intercalarse en la cuadrícula; cada tarjeta muestra su categoría.
- (Resuelto en la ronda siguiente) el aviso del filtro vacío de `/menu` recuperó su
  cobertura y captura en la E2E.

## Ronda de regresiones A1–A6 (2026-10-23)

La revisión independiente de `5dc8147` registró seis regresiones. El código de API de ese
commit ya cumplía **A1** (GET `/api/menu/products?category=` ajena/inexistente → 404, con
ambas variantes en E2E) y **A2** (guard de categoría dentro del propio `UPDATE`); el SHA
de esta ronda `18fa6e7` completa la cobertura pendiente y el resto:

1. **A2 (cobertura).** PATCH de producto con `categoryId` inexistente responde 404 y la
   fila queda intacta: tras los intentos fallidos (ajena e inexistente) se verifica en el
   servidor `categoryId=dev-cat-cafes`, `priceClp=6900` y `active=false`.
2. **A3.** `expectClean` descarta SOLO el 409 del borrado de categoría con productos
   (línea exacta `409 …/api/menu/categories/:id` más el aviso de consola de Chromium
   correlacionado), sin truncar el historial ni silenciar otros 4xx/5xx: cualquier otro
   fallo HTTP o de consola sigue rompiendo la suite. El auto-acepte global de diálogos
   salió de la auditoría; el test controla aceptar/rechazar y registra el texto con el
   nombre de cada elemento.
3. **A4 (cobertura restaurada).** Rechazar la confirmación no envía la petición (la fila
   persiste) y aceptarla elimina; precio 0 crea producto gratuito visible como `$0` con
   aviso «precio $0»; el precio vacío conserva también el valor del precio en alta, y el
   nombre de categoría se conserva tras el error de orden; `/menu` con filtro sin
   coincidencias muestra el mensaje que nombra «Cafés», oculta la cuadrícula, conserva la
   selección `dev-cat-cafes` y genera la captura `t03-menu-filtro-vacio`; volver a
   «Todas» recupera las coincidencias.
4. **A5.** Purga `purgeT03Leftovers` de sobras sintéticas (marcas «Producto T03 »,
   «Producto API T03 », «Agua T03 » y «Categoría T03 »/«Categoría API T03 ») antes de
   medir, y baselines dinámicos contra la API en `/admin/menu` (total e inactivos) y
   `/menu` (activos), además del cuerpo real de cada búsqueda/filtro para comparar el
   DOM. Sin conteos fijos por datos sobrantes.
5. **A6.** `adminClient` y `browserLoginAdmin` reingresan con la contraseña E2E tras el
   cambio obligatorio (Better Auth revoca las sesiones previas) y comprueban
   `needsPasswordChange=false` y local activo. El apartado del handoff general
   (`docs/SESSION_HANDOFF.md`) queda para el coordinador: fuera del alcance de la
   tarjeta T03.

Verificación de esta ronda (worktree, puerto 5183 `--strictPort`, `--workers=1`,
`flock ~/.cache/herdr/pesado.lock` en el pesado): `vp check` OK (119 archivos;
0 avisos/errores en 83), `vp test` OK (19 unitarios), `vp build` OK, re-seed OK y
Playwright **6/6**. Logs `.tmp/t03-a6-{check,test,build,seed,e2e}.log`; capturas nuevas:
`t03-{admin-inicial,admin-final,menu-inicial,menu-busqueda,menu-filtro-vacio,
menu-final}-{escritorio,movil}.png` en `.tmp/mesas-t03/`. El servidor quedó cerrado y el
puerto 5183 libre. La corrida de cierre sobre `18fa6e7` volvió a pasar 6/6
(log `.tmp/t03-a6-final-e2e.log`).

Riesgos abiertos:

- La E2E corre con `--workers=1`: en paralelo, dos pruebas cambiarían a la vez la
  contraseña del único admin sintético.
- La primera corrida tras un seed deja la contraseña E2E `Mesas-E2E-Admin-2026!` en el D1
  local del worktree (dato de ejemplo, nunca de producción).
- La revisión independiente de `18fa6e7` sigue pendiente; no se integró ni publicó nada.

## Ronda de la revisión DeepSeek (2026-10-23)

Ejecutor: `opencode/glm-5.3-flash-free` (principal gratuito autorizado; solo código y
fixtures sintéticos). Base: rama limpia en `73f472e` con la ronda A1–A6 registrada; sin
alterar ni reescribir commits previos. Cuatro hallazgos accionables y una anotación:

1. **A3 (auditoría de fallos esperados).** La auditoría de respuestas registra
   `método status URL` (antes solo `status URL`), de modo que el fallo tolerable es un
   método concreto. `expectClean` ya no descarta por patrón glob: recibe el listado de
   fallos provocados a propósito y exige que **cada línea ocurra exactamente una vez**,
   junto con su aviso de consola correlacionado (cero ocurrencias o repetidas → fallo del
   test). Los errores inesperados fallan: cualquier 4xx/5xx no declarado, cualquier
   variante de método/URL, cualquier repetición y cualquier fallo de red (`requestfailed`,
   auditado con método, URL y causa) rompen la suite. Las únicas excepciones declaradas
   son el `DELETE 409` de la categoría concreta del test, el `PATCH 500` sintético de A4
   —exigido exactamente una vez— y el `GET 503` sintético del refresco posterior a un
   PATCH exitoso, también exigido una vez; nada se oculta.
2. **A4 (edición en línea resiste fallos del PATCH).** `ProductRow` cerraba el
   formulario incondicionalmente al enviar. Ahora `onSave` usa el contrato mínimo
   `(productId, input) → Promise<boolean>` —el mismo que ya usaba el alta en
   `CreateForms`— y la página devuelve `true` solo tras la confirmación del servidor; el
   formulario se cierra recién con éxito y conserva los valores escritos si el PATCH
   falla (ese caso muestra el mensaje de error de la página). La ruta sintética se limita
   a `PATCH` y al pathname exacto del producto editado; cualquier otro método o URL pasa
   con `route.fallback()`. El resultado del PATCH se separa del refresco posterior: si el
   PATCH confirma 2xx, el editor se cierra aunque falle
   `reloadProducts`/`refreshCategories` y el aviso pide recargar sin afirmar que el
   guardado falló. Cobertura E2E: (a) PATCH 500 sintético exacto que se activa una sola
   vez: la alerta muestra el mensaje sintético, el valor escrito (9900) sigue en el
   campo, el formulario sigue abierto y la fila conserva el valor del servidor (7.300);
   (b) PATCH exitoso seguido de un GET de refresco 503 sintético una sola vez: editor
   cerrado, aviso de refresco y, tras recargar, el valor guardado (7.300) aparece en la
   fila. Los 400/409/404 reales del resto del flujo no pasan por las rutas interceptadas.
3. **A5 (purga verificada).** `purgeT03Leftovers` valida cada GET inicial/final
   (`response.ok()` y que la forma contenga el array `products`/`categories`, sin `?? []`)
   y cada `DELETE` de producto/categoría (`response.ok()`, pathname exacto del endpoint y
   cuerpo `{ success: true }`, comprobados antes de aceptar el cuerpo). Un fallo rompe con
   **status y URL** en el mensaje (p. ej. una categoría sobrante con productos respondería
   409). Al terminar reconsulta y **falla si queda cualquier sobra marcada T03** en el
   local, productos o categorías: una purga en silencio ya no puede contaminar los
   baselines.
4. **A2 (carrera verificada por diseño, no por prueba concurrente).** La revisión
   confirma que los guards atómicos parecen correctos y no existe prueba de concurrencia;
   no se añadió una E2E de carrera a propósito (sería frágil: depende de tiempos y
   planificación del worker). Lo que garantiza la No-violación es el diseño verificado por
   inspección del SQL: el cambio de categoría viaja dentro del propio
   `UPDATE products … WHERE … exists (select … from categories …)`, y la eliminación de
   categoría es un único `DELETE categories … WHERE … not exists (select … from products
   …)`, ambos con el guard de admin activo dentro de la sentencia; SQLite (motor de D1)
   serializa la sentencia, así que no hay ventana entre comprobación y escritura que
   dispare una FK rota o un borrado en cascada. Las pruebas de 404 (categoria ajena e
   inexistente en `PATCH`, producto intacto tras los intentos) quedan intactas y siguen
   cubriendo el contrato visible; la garantía de la carrera es estructural, no de test.

Verificación de la ronda (worktree, puerto 5183 `--strictPort`, `--workers=1`, trabajos
pesados bajo `flock ~/.cache/herdr/pesado.lock`):

- `vp check` → **OK** (119 archivos formateados; 0 avisos, errores de lint o tipos en 83).
- `vp test` → **OK** (3 archivos, 19 unitarios).
- `vp build` → **OK** (`built in 303ms`).
- Re-seed OK (`vp env exec -- npx void db seed`) y Playwright → **6/6** (38.8 s) con la
  invocación correcta del repo: `PORT=5183 BASE_URL=http://127.0.0.1:5183 vp exec
  playwright test tests/e2e/03-menu.spec.ts --workers=1`. Importante para el integrador:
  la config de Playwright toma el puerto de `PORT`/`BASE_URL` (por omisión 5173); sin
  esas variables los tests de navegador apuntan a un servidor distinto del 5183 mientras
  los de API fijan su propio `baseURL`, y la ronda falla el login — primera corrida
  invalidada por eso y descartada, con la correcta a continuación en el mismo log.
- Log E2E: `.tmp/t03-deepseek-e2e.log`; check/test/build:
  `.tmp/t03-deepseek-{check,test,build}.log`; seed: `.tmp/t03-deepseek-seed.log`.
  Capturas nuevas en `.tmp/mesas-t03/` (12 PNG del cierre, incluidas
  `admin-inicial/final` tras el flujo A4 con 500 sintético).
- El servidor del worktree quedó cerrado y el puerto 5183 libre; no se tocó ningún
  proceso de otros proyectos (5109/LiteClock sigue a cargo de su coordinador).

Corrección de los hallazgos de la revisión de `04684dc` (misma fecha):

- **A5:** la purga exige `ok()` y pathname exacto en cada DELETE, valida arrays en los
  GET inicial/final y falla ante cualquier sobra T03 restante; ya no usa `?? []`.
- **A4:** el PATCH sintético queda restringido a `PATCH` + endpoint exacto del producto
  (otros métodos/URLs pasan) y un PATCH 2xx cierra el editor aunque falle el refresco,
  con aviso de recarga. La E2E cubre PATCH 500 y refresco GET 503, cada uno una vez.
- **A3:** la auditoría incorpora `requestfailed` con método, URL y causa; los fallos
  inesperados siguen rompiendo la suite y solo se declaran las excepciones exigidas.
- Verificación: `vp check` → **OK** (119 archivos; 0 avisos/errores en 83), `vp test` →
  **OK** (3 archivos, 19 tests), `vp build` → **OK**, re-seed OK y Playwright → **6/6**
  (51.4 s) con `--workers=1`, puerto 5183 `--strictPort` y `vp exec playwright test`.
  Logs: `.tmp/t03-review2-{check,test,build,seed,e2e}.log`; capturas actualizadas en
  `.tmp/mesas-t03/`. Servidor cerrado y puerto 5183 libre.

Riesgos abiertos de esta ronda:

- **Preexistente y fuera del alcance de la tarjeta T03** (registrado aquí a pedido de la
  revisión, sin cambio de comportamiento en esta ronda): la **alta de producto al empezar
  sin categorías** —sin categorías no hay destino disponible para el alta. Es una regla de
  la pantalla nueva (una categoría es precondición del producto); resolverlo implicaría
  decidir producto (¿crear junto una categoría?, ¿bloquear con aviso guiado?) y debe
  planificarse como tarjeta separada.
- La revisión independiente de esta ronda sigue pendiente; no se integró ni publicó nada.
  La E2E sigue corriendo con `--workers=1` (contraseña única del admin sintético).

## Correcciones tras la revisión independiente (POST-173468a)

Nueve hallazgos devueltos a verde sin tocar el contrato cerrado, el esquema, las
dependencias ni los archivos prohibidos:

1. **Precio vacío o de solo espacios** en alta y edición: `Number("")` y `Number("   ")`
   valían 0 y creaban/graban un precio gratis sin avisar. Ahora se rechaza el texto
   vacío con error visible antes de convertir; el `0` literal sigue siendo válido y se
   muestra como `$0`.
2. **Confirmación explícita antes de borrar** productos y categorías en `/admin/menu`
   (`window.confirm` con el nombre del elemento). Rechazar el diálogo no envía la petición.
3. **GET productos con `category` inexistente o ajena responde 404** conforme al contrato
   (antes devolvía lista vacía en silencio). cubierto también en E2E.
4. **Orden de categoría inválido o vacío** en alta y edición: error visible y nada se
   guarda en silencio (antes `Number("")` producía un 0 oculto y lo enviaba).
5. **Formularios de alta conservan los campos si la API falla** y se limpian solo tras el
   éxito confirmado por el servidor (`onCreate` ahora devuelve si el alta fue confirmada).
6. **PATCH de producto protege el cambio de categoría en una sola sentencia**: el guard
   `exists(...categories...)` viaja dentro del `UPDATE`, de modo que SQLite serializa la
   sentencia y no hay ventana de carrera FK; si no hay coincidencia se distingue 404 de
   categoría de 404 de producto.
7. **Aviso de precio con `formatClp`** en `/admin/menu` (antes mostraba el número crudo).
8. **`/menu` con filtro sin coincidencias**: el estado del filtro vacío ahora muestra un
   mensaje que nombra la categoría elegida (antes la cuadrícula quedaba en blanco) y la
   selección permanece visible en el formulario.
9. **T03_RESULT documenta `includeInactive` correctamente**: solo admite ausencia o `1`;
   un `0` explícito u otro valor responde `400 INVALID_INPUT` (antes decía `0|1`).

E2E ampliado en `tests/e2e/03-menu.spec.ts`: precio vacío en alta/edición, precio 0
literal, orden de categoría vacío/inválido, confirmación de borrado (rechazo conserva el
elemento, aceptación lo elimina), 404 de `category` inexistente/ajena en GET y de
`categoryId` ajeno/inexistente en PATCH sin modificar el producto, y el estado vacío del
filtro en `/menu` (captura nueva `t03-menu-filtro-vacio`).

10. **Login E2E tras rotar la contraseña inicial**: el boundary de autenticación omite
    `needsPasswordChange` en la respuesta de sign-in, por eso los helpers leen el estado
    desde `/api/venues/session`. Cambiar la contraseña revoca las sesiones anteriores; los
    helpers de API y navegador vuelven a iniciar sesión con la contraseña E2E. Esto evita
    que la navegación siga redirigiendo a «Define tu contraseña».

Resultado final: Playwright pasó 6/6 (móvil, escritorio y API), `vp check` y `vp test`
pasaron, el build de producción pasó y el servidor de prueba en 5183 quedó cerrado. La
revisión independiente final del diff corregido está pendiente porque se agotó la cuota
gratuita diaria de OpenCode; esta entrega aún no se integra a main.

## Contrato de la API de lectura del menú (para T05 y T08)

Ruta (server autenticado, tras la carga inicial la usa el cliente):

- `GET /api/menu/products?q=<texto>&category=<categoryId>&includeInactive=1`
  → `200 { products: MenuProduct[] }`.

Semántica:

- Response shape: `products: Array<{ id: string; categoryId: string; categoryName: string;
  name: string; priceClp: number; active: boolean; sortOrder: number }>` (camelCase,
  `priceClp` número entero).
- Solo activos por defecto. `includeInactive` solo admite **ausencia o `1`** (un `0`
  explícito u otro valor responde `400 INVALID_INPUT`). `includeInactive=1` requiere
  `menu:manage` (admin); mesero
  u otro rol sin el permiso reciben `403`.
- `q`: búsqueda por nombre normalizada en servidor (Unicode NFD, sin marcas
  diacríticas, minúsculas): `cafe` encuentra `Café`. Se aplica después de limitar por
  local: jamás revela datos de otro venue.
- `category`: id de categoría del propio local; primero se valida el local (404 si es
  de otro local o inexistente).
- Sin encabezado `X-Venue-Id` verificado: 400; encabezado distinto del local activo:
  409 `VENUE_CONTEXT_CHANGED` (tras esto la UI reconfirma en `/venues`, sin reintentos).
- Orden determinista por `sortOrder`, `name` e `id`. Alimentos del local activo solamente.
- En `/menu` las cantidades viven en estado local de la pestaña (sin persistencia ni
  pedidos): T05 debe leer ese estado o replicar el patrón al armar la cuenta.

## Evidencia

- Capturas nuevas (ambos proyectos): `.tmp/mesas-t03/t03-{admin-inicial,admin-final,
  menu-inicial,menu-busqueda,menu-final}-{escritorio,movil}.png`.
- Logs de verificación final del proyecto: `.tmp/t03-final-{check,test,build}.log` y
  `.tmp/t03-final-e2e.log`.
- La suite API de la spec valida aislamiento cross-venue (local B solo ve lo suyo:
  consulta vacía de `Americano`, 404 al parchar `dev-product-americano`, borrado de
  categoría ajena 404...) y roles (mesero lee, filtro inactivo 403, escritura 403).
