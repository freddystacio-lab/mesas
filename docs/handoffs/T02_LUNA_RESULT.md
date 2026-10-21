# Resultado T02 · fase B · UI

**Estado:** suite UI aprobada en este worktree; entrega local pendiente de integrar.
**Rama:** `feat/t02-auth` · **base recibida:** `21462b7` · **puerto:** `5182`.
**Modelo:** esta interfaz no expone el identificador del modelo activo, así que no puedo certificar
que haya sido Luna. No usé fallback a Sol.
**Alcance:** `tests/t02/ui/t02-ui.mjs`, capturas de `docs/capturas/t02/final/` y este informe.
No se modificaron núcleo, rutas, contratos, clientes, loaders, páginas TSX, formularios ni
componentes. No se repitieron las pruebas de contexto de local, seguridad del formulario,
transición, HTTP o esquema. No se tocaron `docs/SESSION_HANDOFF.md` ni la tarjeta.

## Diagnóstico del acceso intermitente

Los dos registros anteriores no contienen el detalle por petición que permitiría establecer
la causa. Por eso **la causa histórica no queda confirmada**. Se hicieron dos sondeos puntuales
con una sesión Playwright propia y fixtures sintéticos, observando únicamente método, pathname,
estado y marcadores visibles:

- Primer sondeo: `POST /api/auth/sign-in/email 200`, `GET /api/venues/session 200` y
  `GET /venues 200`; la navegación llegó a `/venues`. La comprobación inmediata del marcador
  ocurrió antes de que React marcara la pantalla lista.
- Segundo sondeo, esperando `data-venue-ready="true"`: misma secuencia de respuestas 200,
  `form=true`, `navigation=venues`, `venue=true`, sin error visible ni fallo de red.

La suite esperaba `waitForURL` con el hito predeterminado `load` antes de esperar la señal React.
El verificador ahora espera `domcontentloaded` y después el marcador de disponibilidad real.
Esto evitó la falla en la suite final, pero la falta de eventos históricos impide afirmar que
ese hito fuera la causa única de los intentos anteriores. Si vuelve a fallar, el verificador
imprime método, pathname y estado de los endpoints de acceso/sesión/local, junto con las señales
de disponibilidad, sin URL completa ni cuerpos.

## Cambios y resultado UI

- El login incorrecto se comprueba antes de guardar `login-error-desktop.png` y
  `login-error-mobile.png`; ambas capturas muestran el aviso real tras la respuesta 401.
  Se inspeccionaron visualmente.
- Se corrigió el selector exacto de `Contraseña inicial` en el flujo de vinculación, que antes
  coincidía también con la opción de radio asociada.
- Pasada final: `vp env exec --node 24 node tests/t02/ui/t02-ui.mjs` — **PASS**,
  13 escenarios, 124 comprobaciones, 0 fallos.
- Flujos cubiertos: acceso inválido/válido, persistencia y logout, local único y selección
  múltiple, cambio de permisos, alta/contenido largo, vinculación y conflicto, CRUD de roles,
  desactivar/reactivar, último admin, cambio de contraseña inicial, pérdida de permiso propio,
  401 real, 403 real, desconexión y teclado/foco.
- Viewports: escritorio `1440×900` y móvil `390×844`. Acceso, locales y personal: sin overflow
  y 0 objetivos medidos menores de 44 px. El escenario de teclado verificó foco visible.
- Capturas finales regeneradas para login, locales y personal en ambos tamaños, más los estados
  de error, local activo, contenido largo, vinculación, último administrador, cambio inicial y
  desconexión. Están en `docs/capturas/t02/final/`.

La primera pasada completa llegó a los 13 escenarios, pero falló solo en el selector ambiguo del
campo de contraseña inicial (antes de crear la cuenta de vinculación). Corregido el selector,
la segunda pasada final quedó aprobada. No se reinició ni sembró la base; las interacciones
fueron con datos sintéticos del worktree.

## Verificaciones finales

Ejecutadas después de corregir el formato:

| Comando                                            | Resultado                                                                                                                                                              |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vp env exec --node 24 vp check`                   | **PASS** · formato, lint y tipos; 95 archivos de formato y 66 archivos sin avisos/errores                                                                              |
| `vp env exec --node 24 vp test`                    | **PASS** · 2 archivos, 8 tests                                                                                                                                         |
| `vp env exec --node 24 vp build`                   | **Exit 0** · bundles SSR y cliente generados. Wrangler avisó que el sandbox no permite escribir su log diagnóstico fuera del worktree; el build terminó correctamente. |
| `PORT=5182 vp env exec --node 24 npm run test:e2e` | **PASS** · 2 pruebas smoke, escritorio y móvil                                                                                                                         |

Una comprobación inicial de `vp check` detectó formato en el test; se aplicó `vp fmt` solo a ese
archivo y el check final quedó en verde. Salidas temporales usadas durante la sesión quedaron en
`.tmp/` y se retiraron antes de entregar; el resumen reproducible está aquí.

## Entrega y límites

La entrega se cierra con commit local en esta rama. No se hizo push, PR, merge ni deploy. La
revisión crítica final continúa fuera de este trabajo y no fue sustituida. El servidor local de
este worktree quedó detenido al cerrar.
