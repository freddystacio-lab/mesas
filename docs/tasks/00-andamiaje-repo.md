# 00 · andamiaje-repo

> **Estado: hecha** el 2026-10-20, salvo los pasos 11 y 12 (repo en GitHub y push), que esperan autorización. Ver `docs/SESSION_HANDOFF.md`.

**Fase:** base (secuencial) · **Dueño:** integrador · **Agente:** general (razonamiento medio)
**Rama sugerida:** `feat/t00-andamiaje` · **Worktree:** `~/projects/mesas-wt/00-andamiaje`
**SHA base:** repositorio nuevo (rama `main`, primer commit `chore: andamiaje inicial`)
**Depende de:** — · **Puerto asignado:** 5173

## Objetivo

Dejar el proyecto ejecutable, con tooling de calidad y CI en verde, listo para que las tareas
paralelas empiecen sobre una base estable. Nada de funcionalidad de negocio en esta tarea.

## Qué hacer

1. Crear `~/projects/mesas` (WSL/Linux, nunca `/mnt/c`). `git init`, rama `main`.
2. Fijar Node: `vp env pin 24` (Void exige ≥ 24.21; el Node global del sistema es v22).
3. `npm install -D void` y `npx void init` → andamiaje **Vite+ + React (Pages) + D1**.
   `void init` es interactivo: si el agente no puede responder los prompts, **pídele al usuario
   que lo ejecute** en `~/projects/mesas` y continúa desde ahí (opciones: toolchain Vite+,
   framework React, starter D1, y en "agent instructions" elegir OpenCode).
4. `.gitignore` completo: `node_modules`, `dist`, `.void`, `.wrangler`, `.env*` (excepto
   `.env.example`), `.dev.vars*`, `*.tsbuildinfo`, `.DS_Store`, estado local de D1/Miniflare.
5. `env.ts` con `defineEnv` (declara solo claves que la app use de verdad) y `.env.example` con
   nombres + valores ficticios. Ningún secreto real en el repo.
6. `vite.config.ts`: `voidPlugin()`, `lint.options.typeAware: true`, `typeCheck` habilitado y
   bloque `test` con Vitest configurado.
7. Hooks: `vp config` (hooks de git) + bloque `staged` que ejecute `vp check --fix`.
8. `.github/workflows/ci.yml`: `voidzero-dev/setup-vp@v1` (Node 24 + cache), pasos
   `vp install` → `npx void prepare` → `vp check` → `vp test` → `vp build`,
   `permissions: contents: read`.
9. `playwright.config.ts` **mínimo**: `webServer` con `vp dev --port ${PORT:-5173}`,
   `use.baseURL` desde `BASE_URL`. (La versión final con proyectos móvil/tablet es de la tarea 08;
   el archivo pasa a ser propiedad de 08 en la onda O5.)
10. Docs base: `README.md` (entrada portable), `AGENTS.md` (reglas estables), `docs/PROJECT_CONTEXT.md`
    (índice de fuentes de verdad), `docs/SESSION_HANDOFF.md` (estado inicial) y copia de
    `docs/tasks/**` desde el directorio de planes.
11. Repo privado en GitHub: `gh repo create mesas --private --source=. --push`
    **autorizado por el usuario el 2026-10-20** (crear el repo, `git init` y el push inicial a `main`).
    No cambia la regla general: cualquier push posterior, PR, merge, deploy o cambio de
    visibilidad sigue requiriendo autorización explícita.
12. Commit inicial + `git push -u origin main` (cubierto por la autorización anterior).

## Archivos permitidos

Todos. Es la tarea fundacional: crea la estructura completa del proyecto.

## Archivos prohibidos

Ninguno. Pero **no** implementes features de negocio (ni auth, ni esquema, ni endpoints): si las
necesitas, deja un `TODO` en `docs/SESSION_HANDOFF.md`.

## Criterios de aceptación

- [ ] `vp dev` levanta la app en `http://localhost:5173` sin errores de consola.
- [ ] `vp check`, `vp test` y `vp build` terminan en verde.
- [ ] `npx void prepare` genera `.void/` (tsconfig, `routes.d.ts`) sin errores.
- [ ] `.gitignore` cubre `.env*` (salvo `.env.example`), `.dev.vars*`, `.void`, `.wrangler`, `dist`, `node_modules`.
- [ ] `.env.example` no contiene valores reales.
- [ ] `env.ts` declara todo lo que la app leerá del entorno; ningún `process.env.X` suelto en el código.
- [ ] CI corre en verde en el primer push (Node 24, cache, `vp install`, `void prepare`, check/test/build).
- [ ] `gh repo view` confirma que el repo es **privado**.
- [ ] `README.md`, `AGENTS.md`, `docs/PROJECT_CONTEXT.md`, `docs/SESSION_HANDOFF.md` y `docs/tasks/**` existen.
- [ ] `git status` limpio; `main` con el commit inicial pusheado.

## Tests que debe pasar

```bash
vp check
vp test
vp build
```

Un test smoke mínimo en el andamiaje es aceptable (no hay lógica todavía).
Verificación manual: abrir la app en `http://localhost:5173` y confirmar que no hay errores en consola.

## Entrega

SHA + informe con la plantilla común. Anota en el informe: **el SHA de `main`** (será la base de
todas las tareas) y la confirmación de que el repo quedó privado.

## Riesgo conocido

`npx void init` es interactivo y puede detenerse esperando input. Si no puedes resolverlo tú,
pídele al usuario que lo ejecute y retoma. No inventes la estructura del andamiaje a mano si el
generador puede hacerlo.
