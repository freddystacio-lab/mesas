# 09 · integracion-verificacion

**Ejecutor:** `codex-high` (coordinador).
**Motivo:** reúne las entregas, revisa sus diferencias y verifica el sistema completo. Si aparece un cambio crítico de datos, dinero o seguridad, se separa para `codex-xhigh`.
**Autorizaciones:** merge, push, PR, deploy y cambios de secretos siguen requiriendo autorización explícita; la clasificación no los autoriza.

**Fase:** cierre · **Dueño:** integrador · **Agente:** general (**razonamiento alto**)
**Rama:** `main` (trabajo directo en `main` o rama `chore/t09-integracion`)
**Worktree:** `~/projects/mesas` (base)
**Depende de:** 02–08 · **Puerto asignado:** 5173

## Objetivo

Integrar las ramas de las tareas paralelas, verificar la app completa como sistema y preparar
la entrega. Es la única tarea que puede fusionar, hacer push y desplegar.

## Qué hacer

1. **Revisión de cada diff** antes de integrar: `git diff main...feat/tNN-...` y lectura de los
   archivos tocados, contrastando contra la sección "Archivos prohibidos" de cada tarea.
   Comprueba en particular: nadie tocó `db/schema.ts` ni `db/migrations/**` fuera de T01;
   nadie editó `shared/rbac.ts` fuera de T02; nadie editó `shared/money/totals.ts` fuera de T05
   ni `shared/money/split.ts` fuera de T06; no hay archivos duplicados con rutas ambiguas.
2. **Aplicar las _solicitudes de cambio_** que los subagentes报告会 (p. ej. montar el
   `VenueSwitcher` en el shell, extender el contrato de la API del menú).
3. **Integración**: merge squash por rama, en orden de dependencias (02, 03 → 04 → 05 → 06 →
   07/08). Tras cada merge: `vp check`, `vp test`, `vp build`.
4. **Verificaciones de integración**:
   - Unitarios y de API completos (`vp test`).
   - Suite E2E de los flujos críticos (de la tarea 08) contra la app integrada.
   - `vp build` limpio y `npx void prepare` sin errores.
   - **Prueba manual de la app integrada**: login de cada rol (mesero, caja, admin) en dos
     dispositivos (celular + tablet), apertura de cuenta, división, propina, cobro, resumen.
   - **Prueba de aislamiento**: dos locales con datos, verificar que nada se cruza (API y UI).
   - **Prueba de red**: cortar la red y comprobar que los errores son explícitos y no hay
     "guardado" falso.
5. **Migraciones y deploy** (solo con autorización explícita):
   - `void db generate` **no debe** generar nada nuevo (si genera, hay un schema desalineado:
     detén el deploy y corrige).
   - Secretos con `void secret put` (nunca en `.env*`).
   - `npx void deploy --platform cloudflare --provision` (la primera vez; después sin `--provision`).
   - Tras el deploy: abrir la URL, revisar consola del navegador, requests fallidos y logs;
     repetir el flujo crítico en el entorno desplegado.
6. **Documentación**: `README.md` (alcance real, comandos, cómo contributionar), `AGENTS.md`
   (reglas estables), `docs/PROJECT_CONTEXT.md` (modelo de datos, decisiones vigentes, límites),
   `docs/SESSION_HANDOFF.md` (estado real, verificaciones ejecutadas y resultado, pendientes).
   Copia final de `docs/tasks/**` con el estado de cada tarea (hecha / parcial / descartada).
7. **Limpieza**: recién después de integrar y verificar, eliminar worktrees y ramas de las tareas
   (checkout limpio confirmado en cada uno).

## Archivos permitidos

Todos (es la tarea de integración).

## Criterios de aceptación

- [ ] Todas las ramas de tareas están integradas (squash) en `main` y `main` está verde.
- [ ] `vp check`, `vp test`, `vp build` en verde sobre `main` integrado.
- [ ] E2E de los flujos críticos en verde sobre la app integrada.
- [ ] Prueba manual con dos dispositivos y tres roles: registrada en el handoff (qué se hizo y qué
      se observó, sin inventar resultados).
- [ ] Aislamiento entre locales verificado.
- [ ] Migraciones del repo = esquema aplicado (sin diff pendiente).
- [ ] Deploy hecho (con autorización) y URL verificada en el navegador, o **explícitamente
      omitido** con el motivo.
- [ ] `docs/` actualizado con el estado real; `docs/SESSION_HANDOFF.md` sin pendientes inventados.
- [ ] Worktrees y ramas limpiados solo tras verificar integración.

## Tests que debe pasar

```bash
vp check
vp test
vp build
vp env exec -- npx void prepare
vp env exec -- npx void db status
PORT=5173 BASE_URL=http://localhost:5173 vp exec playwright test
```

## Reporte final al usuario

Explicar en lenguaje simple: qué se construyó, cómo probarlo (pasos concretos en el local),
qué quedó fuera de la v1, qué riesgos siguen vivos y qué decisiones le corresponden.
Sin credenciales, sin datos personales.
