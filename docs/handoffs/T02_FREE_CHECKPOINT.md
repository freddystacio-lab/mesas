# Checkpoint T02 · fase B (trabajador free) — WIP, no aprobado

**Estado:** checkpoint de trabajo para transferir a otro trabajador (Luna).
**NO constituye aprobación de la fase B ni de T02.** No hay integración, push, PR ni deploy.

- Trabajador: `free` (OpenCode Build `opencode/minimax-m3.1-flash-free`, sin fallback de pago).
- Rama: `feat/t02-auth` · Worktree: `/home/freddy/projects/mesas-wt/02-auth`
- Base: `9febc4987fdc1bb8f92cc04852ce2ddc078baf72`
- Puerto asignado: 5182 (servidor propio detenido al cerrar este checkpoint).
- Fecha: 2026-10-21

Este archivo sustituye, solo para este punto de traspaso, el resumen de sesión: no se
modificaron `docs/SESSION_HANDOFF.md` ni la tarjeta `docs/tasks/02-auth-roles-locales.md`.

## 1. Alcance respetado

Solo se tocaron archivos del reparto de fase B:

| Archivo                                | Cambio                                                                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/t02/ui/t02-ui.mjs`              | Verificador de fase B reescrito (WIP, ver sección 4)                                                                                        |
| `src/features/staff/styles/staff.css`  | Presentation: la fila de personal puede partir nombre y correo largos                                                                       |
| `src/features/auth/styles/base.css`    | Presentation: la barra de sesión puede partir el correo largo                                                                               |
| `docs/capturas/t02/antes/**`           | Capturas de línea base, escritorio y móvil                                                                                                  |
| `docs/capturas/t02/despues/**`         | Capturas tras el ajuste visual                                                                                                              |
| `docs/capturas/t02/final/**`           | Capturas de la suite general (parciales: solo el bloque visual)                                                                             |
| `docs/handoffs/T02_FREE_CHECKPOINT.md` | Este informe                                                                                                                                |
| `docs/handoffs/logs/*.log`             | Salidas de las ejecuciones, sin credenciales                                                                                                |
| `package-lock.json`                    | Corrección pendiente del coordinador: versión raíz de Playwright fijada a `1.64.0`, igual que `package.json`. Sin otros cambios de paquetes |

Sin cambios en núcleo, `auth.ts`, rutas, contratos, clientes `api.ts`, loaders `.server.ts`,
`shared/**`, `db/**`, `pages/**`, `src/features/**/components/**`, `vite.config.ts`,
`playwright.config.ts`, `env.ts` ni `.env*`. Sin instalaciones, sin secretos, sin datos reales,
sin acciones remotas. No se ejecutaron `form-security.mjs`, `venue-transition.mjs`, las suites
HTTP ni las pruebas de esquema: no se repitieron verificaciones ya aceptadas.

## 2. Qué hace ahora el verificador

`tests/t02/ui/t02-ui.mjs` (reescrito sobre la base heredada de la fase B):

- Espera señales reales de disponibilidad: `form[data-form-ready="true"]` y
  `[data-venue-ready="true"]`. Sin pausas arbitrarias para ocultar carreras.
- Observador por escenario: registra método, pathname y estado de cada respuesta; distingue
  respuestas negativas previstas (401/403/409), errores de JavaScript y fallos de red. Cada
  negativa se declara **antes** de disparar la acción que la provoca.
- Diagnósticos sanitizados: se ocultan URL, correos, consultas de credenciales y secuencias
  largas. No se imprimen cookies, tokens, cabeceras ni cuerpos. Sin HAR, trazas ni storageState.
- Corrige los supuestos de fixtures del contrato: un único local se selecciona automáticamente
  (`admin2` solo tiene A, `caja` solo tiene A); `admin` conserva B con rol caja tras
  desactivarse en A; `multi` es mesero en A y administrador en B.
- Escenarios previstos: acceso incorrecto, acceso correcto con persistencia y cierre de sesión,
  selección automática, elección de local y cambio de permisos, alta y contenido largo, vincular
  y conflicto de alta, cambio de rol/desactivación/reactivación y último administrador, cambio
  de contraseña inicial, pérdida de permiso propio, 401 real con cookies borradas solo en
  memoria, 403 real por pérdida de rol desde otra sesión sintética, desconexión, y teclado con
  foco visible y objetivos de 44 px.
- Fases: `CAPTURE_PHASE=antes|despues|suite` y `CAPTURE_LABEL=<carpeta>`.

## 3. Defecto visual encontrado y corregido (con evidencia)

**Línea base (`CAPTURE_PHASE=antes`, estilos originales):** la pantalla de personal desborda
en horizontal en móvil (390 px de viewport) por la fila con nombre de 80 caracteres sin
espacios y correo de 77 caracteres:

```
medida mobile personal: desborde=si (860/390)
```

Elementos señalados: `div.mesas-person__info`, `span.mesas-person__name`,
`span.mesas-person__email`, `span.mesas-person__state`, `div.mesas-person__actions`.
Captura: `docs/capturas/t02/antes/staff-mobile.png`.

**Corrección (solo estilos):** `min-width: 0` en `.mesas-person__info` y
`.mesas-person__actions`, y `overflow-wrap: anywhere` en nombre y correo de personal y en la
barra de sesión.

**Medición posterior (`CAPTURE_PHASE=despues`):**

```
medida mobile personal: desborde=no (390/390) objetivos<44px=0
medida desktop personal: desborde=no (1440/1440) objetivos<44px=0
```

Sin hallazgos en escritorio ni en móvil. Capturas: `docs/capturas/t02/despues/`.

Los objetivos táctiles de 44 px ya se cumplían antes de este cambio (0 objetivos menores de
44 px en las cuatro pantallas medidas, en ambos tamaños).

## 4. Suite general: dos pasadas fallidas (sin tercera pasada)

La fase `suite` (bloque visual + escenarios funcionales) **no llegó a verde**. Falló en el
bloque visual, antes de ejecutar los escenarios funcionales. Ningún intento fallido se
presenta como aprobado.

| Pasada | Comando                                       | Falla                                                                                                                         | Registro                                     |
| ------ | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| suite1 | `vp env exec -- node tests/t02/ui/t02-ui.mjs` | Espera `[data-venue-ready="true"]` agotada (20 s) tras el acceso: la URL ya era `/venues` pero la pantalla no llegó a "lista" | `docs/handoffs/logs/suite1-visual-phase.log` |
| suite2 | `vp env exec -- node tests/t02/ui/t02-ui.mjs` | `page.waitForURL` agotado: el acceso no navegó a `/venues`                                                                    | `docs/handoffs/logs/suite2-visual-phase.log` |

Lo que sí consta de esas dos pasadas:

- El bloque de preparación (crear la persona de contenido largo) y las dos capturas del
  acceso se completaron en ambas.
- En ambas, el acceso con `admin@fixture.invalid` falló de forma intermitente: una vez la
  navegación ocurrió sin que la pantalla quedara disponible y otra vez no navegó.
- Una ejecución aislada del mismo acceso con Chromium (fuera del repositorio, script de
  sondeo) **sí** funcionó de forma correcta: `POST /api/auth/sign-in/email 200`,
  `GET /api/venues/session 200`, `GET /venues 200`, `data-venue-ready` presente. Eso apunta
  a un comportamiento intermitente del entorno de desarrollo o a un límite de peticiones de
  acceso por IP en el runtime local, no a un fallo determinista del verificador.
- Causa **no confirmada**: no se investigó el núcleo (aprobado) ni el límite de peticiones, por
  indicación del coordinador. Queda pendiente de diagnóstico en la revisión crítica.

## 5. Estado del D1 local de este worktree (sintético)

- Fixtures originales (`admin`, `admin2`, `multi`, `caja`, `outside`): **sin cambios** de rol ni
  de estado. Los escenarios funcionales nunca llegaron a ejecutarse.
- Personas sintéticas creadas por la preparación: `ui-largo80-…@fixture.invalid` (mesero,
  activa, local A) y `ui-largo-…@fixture.invalid` (mesero, **desactivada** por la preparación
  para no mezclar la fila antigua con la nueva). Ninguna es administradora: no altera el
  supuesto de último administrador.
- La persona con nombre de 80 caracteres sin espacios y correo de 77 caracteres quedó creada
  y activa para poder repetir las capturas.
- No hubo reset, seed ni migraciones. No se leyó el estado de D1 ni credenciales.

## 6. Pendientes para el siguiente trabajador

1. Diagnosticar el fallo intermitente de acceso en el runtime local (suite1 y suite2) sin tocar
   el núcleo aprobado; documentar la causa antes de reintentar.
2. Ejecutar la fase `suite` completa hasta verde: 13 escenarios funcionales, más el bloque
   visual con sus comprobaciones de desborde y de 44 px.
3. Revisar las capturas de `docs/capturas/t02/final/**`: hoy solo contienen el bloque visual de
   las dos pasadas fallidas y deben regenerarse con la suite en verde.
4. Revisar en navegador el caso de **dos pestañas** que detectó la revisión crítica: queda
   explícitamente fuera de este checkpoint y no fue corregido aquí.
5. Mantener el montaje de `VenueSwitcher` y el menú de usuario en `src/components/shell/**` como
   solicitud al integrador: no se tocó el shell.
6. Tras la suite en verde: `vp check`, `vp test`, `vp build` y `npm run test:e2e` con
   `PORT=5182` y el servidor listo, una sola vez al final.
7. Actualizar `docs/SESSION_HANDOFF.md` y la tarjeta T02 con el resultado real; este
   checkpoint solo sirve para el traspaso.

## 7. Entorno al cerrar

- Servidor propio `vp dev --host 127.0.0.1 --port 5182 --strictPort` detenido; puerto 5182
  libre. El servidor del puerto 5184 (trabajador crítico en otro worktree) no se tocó.
- Sin procesos de prueba propios vivos.
- Árbol de trabajo con el commit de este checkpoint; sin push, PR, merge ni deploy.
