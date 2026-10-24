# Estado — Mesas
Actualizado: 2026-10-24 16:37 -03 · Coordinador: GPT-5.6 High · Rama: main @ 56dcfda

## Tarjetas
| Tarjeta | Estado | Integración |
|---|---|---|
| T00 andamiaje | Completa | Integrada |
| T01 esquema y migraciones | Completa | main @ e007028 |
| T02 auth, roles y locales | Completa | main @ e007028; CI aprobada |
| T03 menú y catálogo | Completa | main @ dfffdbd |
| T04 mapa de mesas | Completa; revisión aprobada | main @ 56dcfda; push pendiente |
| T05 cuenta e ítems | Pendiente | Espera T04 |
| T06 división, propina y cierre | Pendiente | Espera T05 |
| T07 resumen del día | Pendiente | Espera T06 |
| T08 PWA, calidad y accesibilidad | Pendiente | Espera T05 y T06 |
| T09 integración y verificación | Pendiente | Espera T02–T08 |

## Trabajo activo
- Sin trabajador ni servidor de Mesas; revisor cerrado y puerto 5184 libre.
- Se conservan 04-mesas y 04-mesas-review; el segundo tiene un cambio generado por vp install.

## Siguiente paso
- Push de main pendiente: el usuario lo autorizó, pero la herramienta lo rechazó por revisión automática.
- T04: check, 54 tests, build, 6 E2E y revisión independiente aprobados; no repetir.
- Playwright de chore/playwright ya está en main vía e007028; no fusionar la rama obsoleta ni usar barber-shop.
- Cascada de ocho escalones registrada. Requesty/Z.AI se omiten mientras no aparezca modelo gratuito en catálogo; Groq excluido.

## Bloqueos y pendientes del usuario
- Push aprobado, bloqueado por la herramienta (exige aprobación del entorno, que no está disponible):
  ```bash
  cd ~/projects/mesas-wt/09-integracion
  git push origin main
  ```
- Limpieza de worktrees requiere OK porque borra carpetas; en la revisión también descarta el lockfile generado:
  ```bash
  git -C ~/projects/mesas-wt/04-mesas-review restore package-lock.json
  git -C ~/projects/mesas worktree remove ~/projects/mesas-wt/04-mesas-review
  git -C ~/projects/mesas worktree remove ~/projects/mesas-wt/04-mesas
  ```
