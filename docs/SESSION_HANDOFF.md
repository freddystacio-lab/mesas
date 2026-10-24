# Estado — Mesas
Actualizado: 2026-10-24 16:32 -03 · Coordinador: GPT-5.6 High · Rama: feat/t04-mesas @ c7227f6

## Tarjetas
| Tarjeta | Estado | Integración |
|---|---|---|
| T00 andamiaje | Completa | Integrada |
| T01 esquema y migraciones | Completa | main @ e007028 |
| T02 auth, roles y locales | Completa | main @ e007028; CI aprobada |
| T03 menú y catálogo | Completa | main @ dfffdbd |
| T04 mapa de mesas | Verificada; revisión aprobada | feat/t04-mesas @ c7227f6; integración autorizada |
| T05 cuenta e ítems | Pendiente | Espera T04 |
| T06 división, propina y cierre | Pendiente | Espera T05 |
| T07 resumen del día | Pendiente | Espera T06 |
| T08 PWA, calidad y accesibilidad | Pendiente | Espera T05 y T06 |
| T09 integración y verificación | Pendiente | Espera T02–T08 |

## Trabajo activo
- Ningún trabajador ni servidor de Mesas activo. El revisor T04 terminó y su pane se cerró.
- El worktree de revisión `mesas-wt/04-mesas-review` conserva un cambio de `package-lock.json` generado por `vp install`; se preservó intacto.

## Siguiente paso
- Ejecutar el squash, commit y push de T04 aprobados por el usuario.
- Check/test/build/Playwright de T04 ya tienen evidencia; no repetirlos sin cambio de código.
- Playwright de `chore/playwright` ya está en main dentro de e007028; la rama tiene un lockfile antiguo y no requiere merge.

## Bloqueos y pendientes del usuario
- OK explícito para integrar T04 y hacer push. Comandos previstos:
  ```bash
  git -C ~/projects/mesas-wt/09-integracion merge --squash feat/t04-mesas
  git -C ~/projects/mesas-wt/09-integracion commit -m "feat(t04): mapa de mesas"
  git -C ~/projects/mesas-wt/09-integracion push origin main
  ```
- El worktree de revisión tiene el lockfile modificado por instalación; conservar hasta autorizar su limpieza.
