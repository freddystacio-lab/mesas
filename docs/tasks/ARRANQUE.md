# Arranque de ejecución — Sistema de cuentas de mesas

Documento de traspaso para el agente de implementación. No requiere decisiones adicionales:
todo lo que sigue está decidido y autorizado.

## 0. Contexto mínimo

- Plan maestro: `plan-cuentas-mesas.md` (misma carpeta).
- Tareas con alcance, archivos permitidos/prohibidos, criterios y tests: `docs/tasks/NN-nombre.md`.
- Reglas comunes, worktrees, informe de entrega: `docs/tasks/README.md`.
- **Autorizado** (2026-10-20): crear `~/projects/mesas`, `git init`, repo **privado** `mesas` en
  GitHub, commit inicial y push a `main`.
- **NO autorizado** sin nuevo visto bueno: pushes posteriores, PRs, merges, deploys a Cloudflare,
  cambios de visibilidad del repo, dependencias nuevas no aprobadas, instalación de herramientas.
- El proyecto se crea en `~/projects/mesas` (WSL/Linux, nunca `/mnt/c`).

## 1. Orden de ejecución

```
T00 (base, integrador)  →  T01 (base, integrador)
   → O1: T02 ∥ T03
   → O2: T04
   → O3: T05
   → O4: T06
   → O5: T07 ∥ T08
   → T09 (integrador: merge, verificación, deploy con autorización)
```

## 2. Fase base — la hace el agente integrador (no delegar)

### T00 · andamiaje

1. `mkdir -p ~/projects/mesas && cd ~/projects/mesas && git init -b main`
2. `vp env pin 24` (Void exige Node ≥ 24.21; el Node global del sistema es v22).
3. `npm install -D void` y luego `npx void init` → **Vite+**, **React (Pages)**, **D1**, y en
   "agent instructions" la opción **OpenCode**.
   - `void init` es interactivo: si no puedes responder los prompts, **pídele al usuario que lo
     ejecute** y continúa desde ahí. No inventes el andamiaje a mano.
4. `.gitignore` completo: `node_modules`, `dist`, `.void`, `.wrangler`, `.env*` (salvo
   `.env.example`), `.dev.vars*`, `*.tsbuildinfo`, `.DS_Store`, estado local de D1/Miniflare.
5. `env.ts` con `defineEnv` + `.env.example` con valores ficticios (sin secretos reales).
6. `vite.config.ts`: `voidPlugin()`, `lint.options.typeAware: true`, `typeCheck`, bloque `test`
   (Vitest).
7. Hooks: `vp config` + bloque `staged` con `vp check --fix`.
8. `.github/workflows/ci.yml`: `voidzero-dev/setup-vp@v1` (Node 24 + cache) → `vp install` →
   `npx void prepare` → `vp check` → `vp test` → `vp build`; `permissions: contents: read`.
9. `playwright.config.ts` mínimo (`webServer` con `vp dev --port ${PORT:-5173}`,
   `use.baseURL` desde `BASE_URL`).
10. Docs: `README.md`, `AGENTS.md`, `docs/PROJECT_CONTEXT.md`, `docs/SESSION_HANDOFF.md`, y copiar
    este directorio de tareas a `docs/tasks/`.
11. `gh repo create mesas --private --source=. --push` + commit inicial.
12. Verificar: `vp check`, `vp test`, `vp build`; `vp dev` levanta en :5173;
    CI en verde.

### T01 · esquema, migraciones, seed

- Leer `01-esquema-datos-migraciones.md` y ejecutarlo completo.
- Salida clave: **el nuevo SHA de `main`**, que será la base de todas las tareas delegadas.
- Verificar el esquema de Better Auth contra la doc instalada (`node_modules/void/skills/void/docs/`)
  antes de escribir migraciones: el backend de Cloudflare propio no crea las tablas de auth.

## 3. Fase paralela — un subagente por tarea

Para cada tarea: crear el worktree, asignar el subagente, revisar el diff, verificar, integrar.

```bash
cd ~/projects/mesas
git fetch && git checkout main && git pull
git worktree add ~/projects/mesas-wt/NN-nombre -b feat/tNN-nombre main
```

### Prompt para el subagente (plantilla)

```
Trabaja en la tarea NN-<nombre> del proyecto ~/projects/mesas.

- Lee primero, completos: ~/projects/mesas-wt/NN-nombre/docs/tasks/NN-<nombre>.md
  y ~/projects/mesas-wt/NN-nombre/docs/tasks/README.md (reglas comunes).
- Tu worktree es ~/projects/mesas-wt/NN-nombre (tu rama es feat/tNN-nombre). No salgas de ahí.
- SHA base: <SHA_DE_MAIN>.
- Puerto para `vp dev`: <PUERTO>.
- Respeta al pie la letra "Archivos permitidos" y "Archivos prohibidos". Si necesitas tocar un
  archivo ajeno, NO lo edites: anótalo como "solicitud de cambio" en tu informe.
- No hagas push, no hagas merge, no despliegues, no instales dependencias nuevas.
- Entrega: SHA de tu rama, informe con la plantilla de README (diff resumido, pruebas y
  resultado, riesgos, decisiones pendientes, solicitudes de cambio) y deja el worktree intacto.
```

### Asignaciones por onda

| Onda | Tareas                       | Puerto | Agente                                       | Modelo   |
| ---- | ---------------------------- | ------ | -------------------------------------------- | -------- |
| O1   | 02 auth-roles-locales        | 5182   | general (fase 1 de investigación: `explore`) | alto     |
| O1   | 03 menu-catalogo             | 5183   | general                                      | medio    |
| O2   | 04 mapa-mesas                | 5184   | general                                      | medio    |
| O3   | 05 cuenta-items              | 5185   | general                                      | **alto** |
| O4   | 06 division-propina-cierre   | 5186   | general                                      | **alto** |
| O5   | 07 resumen-dia               | 5187   | general                                      | medio    |
| O5   | 08 pwa-calidad-accesibilidad | 5188   | general                                      | medio    |

Ojo: O1 y O2/O3/O4/O5 son **secuenciales entre ondas** salvo donde la tabla indica paralelismo
(dentro de una misma onda sí van en paralelo, en subagentes separados).

## 4. Integración (T09)

- Leer `09-integracion-verificacion.md` y ejecutarlo completo.
- Merges squash en orden: 02, 03 → 04 → 05 → 06 → 07/08.
- Tras cada merge: `vp check`, `vp test`, `vp build`.
- Aplicar las _solicitudes de cambio_ de los subagentes (p. ej. montar el `VenueSwitcher` en el
  shell, enganchar los seeds en `db/seed.ts`).
- Verificación manual con dos dispositivos y tres roles; aislamiento entre locales; corte de red.
- **Deploy a Cloudflare: pedir autorización explícita al usuario en ese momento.**
- Actualizar `docs/SESSION_HANDOFF.md` con el estado real y lo verificado.
- Limpiar worktrees y ramas solo tras verificar que el trabajo quedó integrado.

## 5. Lo que el usuario NO tiene que hacer

- Nada, salvo dos casos puntuales: (a) ejecutar `npx void init` si el wizard no se puede
  automatizar, y (b) autorizar el deploy en la T09.
