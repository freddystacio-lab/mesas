# T02: retorno crítico por contexto entre pestañas

Base: rama de preparación `feat/coordinacion-t02` en `9febc49`.
Revisión crítica 2026-10-21: P1 confirmado en `src/features/staff/api.ts`.
Una pantalla puede mostrar A y escribir en B tras cambiar la cookie compartida en otra pestaña.

Ejecutor: `codex -p critico` (Sol high), un solo propietario de rama/worktree aislados.
Free sigue en 02-auth exclusivamente estilos, suite general y documentación de fase B.

## Delta obligatorio

- Cada lectura cliente de personal y cada alta/vinculación/PATCH lleva el local esperado
  de la vista. El servidor verifica identidad, pertenencia y local activo firmado, y compara
  la precondición con ese contexto. Nunca usa el ID cliente como autorización.
- Ausencia, formato inválido o discordancia en escrituras no produce cambios. Discordancia:
  respuesta pública 409 `VENUE_CONTEXT_CHANGED`, sin datos de personal anterior.
- La página limpia su lista y vuelve a confirmar el contexto cuando recibe ese conflicto;
  no reenvía automáticamente escrituras. Para cargas posteriores a cambio de local, enlazar
  también la lista al contexto recién confirmado. Loader SSR usa contexto verificado.
- No cambiar sesión nativa, cookies, esquema, migraciones, semillas, dinero ni formularios.
- No modificar estilos ni `tests/t02/ui/t02-ui.mjs`, propiedad de free.
- Alcance: shared/auth/contracts.ts, shared/auth/staff.ts, shared/rbac.ts solo si necesario,
  shared/validation/staff.ts, routes/api/staff/**, src/features/staff/api.ts,
  src/features/auth/api.ts y components/errors.ts si necesario, pages/admin/staff/index.tsx,
  pages/admin/staff/index.server.ts si necesario; un test nuevo focalizado bajo tests/t02/;
  este informe. No modificar tarjeta/handoff compartidos hasta integración del coordinador.

## Verificación proporcional

Prueba nueva de dos pestañas con una sesión administradora en A/B y objetivo perteneciente
a ambos: A visible, B seleccionado en otra pestaña, POST y PATCH obsoletos rechazados,
A y B intactos; contexto confirmado permite operaciones normales solo en local correcto.
Cubrir precondición ausente/manipulada y cambios de contexto durante carga de lista.
Solo fixtures sintéticos en D1 NUEVO del worktree; puerto 5184 exclusivo.
Playwright propio del proyecto, sin barber-shop, sin instalación ni HAR/traces/storageState.
No repetir form-security, venue-transition, esquema ni suites HTTP ya aprobadas.
Check/test/build al final; registrar resultado, límites, SHA; servidor detenido, árbol limpio.
No main/push/PR/deploy/secretos. No abrir trabajadores adicionales.

## Informe de entrega — 2026-10-21

- Rama: `fix/t02-venue-context`; worktree: `/tmp/mesas-t02-context`.
- Base real: `ec4ef7f68c4089cd0d0337f0775cf65dd33b57fb`.
- Ejecutor único, sin delegación. Antes de cambiar archivos se verificaron los metadatos
  de la sesión: modelo `gpt-6.1-sol`, esfuerzo `high`.
- SHA de entrega: el commit local de esta rama que incluye este informe; se comunica
  literalmente en la respuesta de entrega (`git rev-parse HEAD`). No integración ni remoto.

### Cambio y contrato público

Todas las llamadas cliente GET/POST/PATCH de personal envían `X-Venue-Id` con el local
de la vista. El servidor verifica la sesión, pertenencia y local activo firmado antes
de comparar ese ID; el ID recibido nunca autoriza ni selecciona el destino SQL.
Sin precondición o con formato inválido devuelve 400 `INVALID_INPUT`; con un local válido
distinto del verificado devuelve 409 `VENUE_CONTEXT_CHANGED`, con solo el error público.
Las escrituras se rechazan antes de consultar la cuenta objetivo o modificar datos.
Si coincide, siguen vigentes el permiso de administrar personal y los predicados SQL
de autorización, aislamiento por local y conservación del último administrador.
Sin sesión o contexto autorizado se conservan los rechazos de acceso correspondientes.

La UI descarta lista y borradores ante el conflicto, bloquea controles y consulta otra
vez el contexto. Carga la lista con el ID recién confirmado y habilita ambos juntos.
No reenvía escrituras. Si vuelve a fallar la recuperación, limpia y sale a locales
o acceso. Las cargas posteriores a selección, alta y revalidación de la propia
pertenencia también llevan el local esperado. SSR usa el ID verificado por su loader.

### Archivos

- `shared/auth/contracts.ts`, `shared/auth/staff.ts`, `shared/validation/staff.ts`.
- `routes/api/staff/index.ts`, `routes/api/staff/[userId].ts`.
- `src/features/staff/api.ts`, `src/features/auth/api.ts`,
  `src/features/auth/components/errors.ts`.
- `pages/admin/staff/index.tsx`, `pages/admin/staff/index.server.ts`.
- Prueba nueva: `tests/t02/ui/venue-context.mjs`.
- Ajustes mecánicos autorizados: helpers de `tests/t02/runtime.mjs`,
  `tests/t02/session-regressions.mjs` y `tests/t02/ui/venue-transition.mjs`.
  Conservan el local de la respuesta de contexto/selección y lo envían a personal;
  no se cambiaron escenarios ni expectativas. `form-security.mjs` usa los clientes
  de la página y no necesitó cambios.
- Este informe. No se tocaron tarjetas, `SESSION_HANDOFF.md`, estilos, `t02-ui.mjs`,
  esquema, migraciones, fixtures, semillas, configuración, dependencias ni sesión/cookies.

### Evidencia ejecutada

```bash
vp env exec -- npx --no-install void prepare
vp env exec -- npx --no-install void db seed --file tests/t02/fixtures.ts --yes
vp dev --host 127.0.0.1 --port 5184 --strictPort
vp env exec -- node tests/t02/ui/venue-context.mjs --baseline
vp env exec -- node tests/t02/ui/venue-context.mjs
vp check
vp test
vp build
```

- `.void` no existía antes de preparar este worktree. Seed aplicado únicamente a su
  D1 nuevo, con los fixtures sintéticos existentes. No instalaciones ni datos reales.
- `--baseline`: capturas previas, no prueba de reproducción del P1 ni suite funcional.
- Regresión nueva final: **14 escenarios, 379 comprobaciones, 0 fallos**, aproximadamente
  dos minutos; Chromium propio del proyecto, escritorio 1440×900 y móvil 390×844.
- Dos pestañas comparten una sesión administradora A/B; objetivo perteneciente a ambos.
  Con A visible y B seleccionado en la otra pestaña, alta, vinculación y PATCH de UI
  devuelven 409. Gates retienen la recuperación real para comprobar lista vacía,
  controles bloqueados, borrador descartado y ausencia de reenvío automático.
- GET/alta/vinculación/PATCH sin precondición, con formato manipulado y con ID válido
  discordante: rechazo público sin personal. Snapshots internos comprueban staff de A/B
  y demás locales, perfiles, cantidad de credenciales y marcadores sin cambios.
  Una precondición coincidente tampoco permite escribir a una cuenta caja.
- Cambio de cookie antes de enviar la carga: lista discordante rechazada y contexto
  recuperado. Cambio después de procesar la lista, con respuesta en vuelo: vista/lista
  conservan su contexto y la siguiente escritura obsoleta es rechazada.
- Tras recuperar contexto, PATCH explícito, alta y vinculación confirmados solo afectan
  A; B conserva sus pertenencias. La prueba restaura la activación del objetivo.
- Consola/JS y solicitudes fallidas inesperadas: cero en la pasada final. Los 409
  deliberados se contabilizan aparte; sin overflow en las capturas comprobadas.
  Sin HAR, traces, storageState, cookies exportadas ni errores crudos en diagnósticos.
- Capturas enmascaradas nuevas, fuera de Git, en `/tmp/mesas-t02-venue-context/`:
  `before-*`, `after-*`, `recovery-{patch,create,link}-*`, `confirmed-*`.
  Se revisaron previas y capturas de recuperación/confirmación en ambos tamaños.
- `vp check`: **OK**, 94 archivos con formato correcto; lint y tipos de 66 archivos
  sin errores ni advertencias (aproximadamente 16 s entre sus etapas).
- `vp test`: **OK**, 2 archivos, 8 tests preexistentes, 620 ms.
- `vp build`: **OK**, SSR 3,20 s y cliente 374 ms, además del arranque.
- `node --check` de los tres helpers modificados y de la prueba nueva: **OK**.
  `git diff --check`: **OK** antes de esta adición documental.
- Servidor terminado; comprobación de socket: **puerto 5184 cerrado**.

### Incidencias, compatibilidad y límites

Un primer intento de prepare usó una ruta de binario inexistente; el comando local
documentado posterior pasó. La primera preparación de la prueba confundió el archivo
interno `metadata.sqlite` con otro D1; se corrigió su filtro. La ejecución restringida
inicial del navegador falló. El primer recorrido completo se interrumpió en el escenario
de vinculación, antes de terminar; no se atribuye aprobación a esos intentos. Se precisó
el selector de radio, se añadió progreso y cierre idempotente de gates; la pasada final
completa es la indicada arriba. Dev/formato requirieron reintento autorizado fuera del
sandbox por caché de Vite en dependencias enlazadas; Chromium también se ejecutó con
autorización. La primera comprobación de socket fue bloqueada; el reintento autorizado
confirmó el cierre. No se ocultaron fallos como aprobaciones.

Las llamadas antiguas a personal requieren ahora el encabezado obligatorio; no se admite
un fallback a la cookie porque anularía la garantía. Los tres helpers existentes quedaron
adaptados mecánicamente, pero **no se ejecutaron** sus suites: no se repitieron HTTP,
sesión, esquema, `form-security` ni `venue-transition`. La evidencia anterior del núcleo
no se atribuye al contrato nuevo. `t02-ui.mjs` permanece bajo responsabilidad de free.

El D1 local conserva únicamente cambios sintéticos de esta prueba: promoción de
`fixture-admin` a administrador en B, dos altas confirmadas en A y vinculación de
`fixture-outside` a A. No reutilizar ese estado para comprobar último administrador;
para repetir esta prueba se requiere D1 nuevo/reset y los fixtures originales, siempre
en el entorno temporal autorizado y con el servidor detenido al sembrar.

Sin decisiones materiales abiertas ni solicitudes de cambios ajenos. Resta la revisión
del delta por el coordinador; no se afirma integración ni aprobación global de T02.
Se entrega commit local y árbol limpio, sin leer identidad Git y sin acciones remotas.
