# Tareas delegables — Sistema de cuentas de mesas

Descompuesta desde el plan aprobado (`plan-cuentas-mesas.md`). Este directorio es la
fuente de verdad del reparto de trabajo: **una tarea = un archivo = una rama = un worktree = un agente**.

> **Estado de estos documentos:** esta carpeta es la fuente de verdad del reparto de trabajo.
> El plan maestro está en [`../PLAN.md`](../PLAN.md). Las copias en `~/.opencode/plan/` son obsoletas.
> La tarea 00 ya está hecha (ver [`../SESSION_HANDOFF.md`](../SESSION_HANDOFF.md)); `ARRANQUE.md` queda solo como historia.

> **Correcciones por Void 1.1.12 (prevalecen sobre cualquier tarjeta o el plan):**
>
> - Comandos de Vite+ directos: `vp check`, `vp test`, `vp build`, `vp dev`. `vp env exec --` solo
>   delante de `npm`, `npx` y `node` (por ejemplo `vp env exec -- npx void db seed`).
> - No existe `.env.example`: Void 1.x solo acepta `.env` local (no versionado). Las variables se
>   declaran en `env.ts` y se documentan en `README.md`.
> - Secretos de producción: `void secret put <NOMBRE>`. `void deploy` nunca sube `.env`.
> - Deploy a la cuenta propia: `void deploy --platform cloudflare` (antes `--backend cloudflare`).
> - Los tests unitarios corren sin los plugins de Void (ver `vite.config.ts`); las pruebas de API
>   que necesiten el runtime de Workers deben resolverse en su tarea, sin tocar `vite.config.ts`.

Índice:

| #   | Tarea                                                        | Fase          | Dueño      | Depende de | Rama                 | Agente                      |
| --- | ------------------------------------------------------------ | ------------- | ---------- | ---------- | -------------------- | --------------------------- |
| 00  | [andamiaje-repo](00-andamiaje-repo.md)                       | base          | integrador | —          | `feat/t00-andamiaje` | general                     |
| 01  | [esquema-datos-migraciones](01-esquema-datos-migraciones.md) | base          | integrador | 00         | `feat/t01-esquema`   | general (razonamiento alto) |
| 02  | [auth-roles-locales](02-auth-roles-locales.md)               | paralela (O1) | subagente  | 01         | `feat/t02-auth`      | general + explore (fase 1)  |
| 03  | [menu-catalogo](03-menu-catalogo.md)                         | paralela (O1) | subagente  | 01, 02     | `feat/t03-menu`      | general                     |
| 04  | [mapa-mesas](04-mapa-mesas.md)                               | paralela (O2) | subagente  | 02         | `feat/t04-mesas`     | general                     |
| 05  | [cuenta-items](05-cuenta-items.md)                           | paralela (O3) | subagente  | 02, 03, 04 | `feat/t05-cuenta`    | general (razonamiento alto) |
| 06  | [division-propina-cierre](06-division-propina-cierre.md)     | paralela (O4) | subagente  | 05         | `feat/t06-cierre`    | general (razonamiento alto) |
| 07  | [resumen-dia](07-resumen-dia.md)                             | paralela (O5) | subagente  | 06         | `feat/t07-resumen`   | general                     |
| 08  | [pwa-calidad-accesibilidad](08-pwa-calidad-accesibilidad.md) | paralela (O5) | subagente  | 05, 06     | `feat/t08-calidad`   | general                     |
| 09  | [integracion-verificacion](09-integracion-verificacion.md)   | cierre        | integrador | 02–08      | `main`               | general (razonamiento alto) |

O = onda. La **onda 0** es secuencial y la hace el integrador. Las ondas O1–O5 contienen
trabajo paralelizable (una tarea por subagente, en worktree propio).

### Clasificación vigente de ejecutores — solo Mesas

La política local de [AGENTS](../../AGENTS.md#coordinación-exclusiva-de-mesas) y
[AGENT_POLICY](../AGENT_POLICY.md) prevalece sobre las etiquetas históricas. Elegir
modelo por rol usando el benchmark reciente cuando exista; si falta o venció, seguir la
cascada de ocho escalones documentada allí. Groq queda excluido. Codex Luna es automático
solo después de agotar los siete escalones gratuitos y confirmar cuota sobre 30 %; se
anota en la tarjeta y se informa al final del turno. Las partes críticas requieren
pruebas específicas y revisión independiente con otro proveedor gratuito cuando haya
uno disponible.

T01/T02 integradas y publicadas, T02 squash e007028; los autores y resultados históricos
se conservan en sus informes. T03–T09 usan el nuevo reparto. Completar contrato antes de
lanzar y mantener archivos/estado separados. Una tarjeta por sesión; un trabajador por
defecto y máximo dos únicamente si el trabajo autorizado es independiente.

Datos/dinero/permisos/seguridad siguen siendo críticos: requieren pruebas específicas
y revisión independiente de otro proveedor gratuito cuando haya uno disponible. Si se
agotan los siete escalones gratuitos y la cuota de Codex no supera el 30 %, dejar la
tarjeta en espera; Codex Luna solo se usa según la regla de la cascada. No usar codex review
salvo petición expresa. Dependencias: T03 necesita T01/T02; T08 espera T07. Estado en
[SESSION_HANDOFF](../SESSION_HANDOFF.md).

---

## 1. Reglas comunes (aplican a todas las tareas)

1. **Una rama, un worktree, un agente.** Cada tarea se ejecuta en
   `~/projects/mesas-wt/<NN-nombre>` creado desde la rama indicada. Nadie más trabaja ahí.
2. **Nadie hace `push`, `merge` ni `deploy`.** Entrega el SHA local de su rama + informe.
   El integrador hace el merge squash y el deploy.
3. **Archivos con dueño único.** Estos los mantiene el integrador y **no se tocan** desde una
   tarea, salvo que el archivo diga explícitamente que esa tarea es su dueño:
   `db/schema.ts`, `db/schema/**`, `db/migrations/**`, `db/seed.ts`, `package.json`,
   `vite.config.ts`, `env.ts`, `wrangler.jsonc`, `.github/workflows/**`, `.gitignore`,
   `src/components/shell/**`, `pages/index.tsx`, `playwright.config.ts` (hasta que 08 lo toma).
   Los **módulos** `db/seed/<dominio>.ts` sí son de la tarea que los crea, pero su enganche en
   `db/seed.ts` lo hace el integrador (pide una _solicitud de cambio_ con el `import` que falta).
4. **Regla del cambio ajeno:** si necesitas tocar un archivo de otra tarea, **no lo edites**.
   Escribe en tu informe una _solicitud de cambio_ precisa (archivo + qué + por qué). El
   integrador la aplica durante la integración.
5. **Node:** el Node global del sistema es v22; el proyecto exige Node ≥ 24.21. Usa siempre
   `vp env exec --` delante de `npm`, `npx` y `node`, y respeta `.node-version`. Los comandos
   `vp` ya usan la versión fijada.
6. **Puertos:** cada worktree usa el puerto de su tabla (columna "Recursos"). `5173` está
   reservado para el worktree base del integrador. Nunca dos worktrees con el mismo puerto.
7. **Datos locales:** cada worktree tiene su propio D1 local (Miniflare). No compartas ni
   commitees estado local (`.void/`, `.wrangler/state/`, bases locales).
8. **Dinero:** solo enteros CLP. Prohibido `float` en cualquier cálculo de monto.
   Redondeos definidos en el plan (sección "Reglas de dinero") y cubiertos por tests.
9. **Multi-local:** toda lectura/escritura filtra por `venue_id` **verificado en servidor**
   contra la tabla `staff`. El `venue_id` que mande el cliente nunca se trusts.
10. **Dependencias nuevas:** no instales paquetes sin aprobación previa. Repórtalo en el
    informe como _solicitud de dependencia_ con motivo y alternativa.
11. **Secretos:** nada de claves ni tokens en el repo, en `.env*` ni en el informe.
    Para desarrollo local usa `.env` (no se versiona) y documenta cada variable en `README.md`.
12. **No borres worktrees ni ramas.** Los limpia el integrador tras integrar.
13. **Entrega con el checkout limpio** (`git status` sin cambios sin commitear) y el informe
    completo (ver plantilla abajo).

### Comandos de verificación (los mismos para todos)

```bash
vp check          # formato + lint + tipos
vp test           # unitarios + API
vp build          # build de producción
```

Playwright (solo tareas con criterio de UI): `PORT=<puerto> BASE_URL=http://localhost:<puerto> vp exec playwright test <spec>`
(o `npx playwright test` si `playwright` no está en `node_modules/.bin`).

### Plantilla de informe de entrega

```
## Tarea: NN-nombre
- Rama: feat/tNN-...   Worktree: ~/projects/mesas-wt/NN-nombre
- SHA final: <sha>
- Archivos tocados: <lista>
- Diff resumido: <qué hace, en 5-10 líneas>
- Pruebas ejecutadas y resultado: <comando> → <OK/fallo>
- Riesgos o supuestos que dejo abiertos: <lista>
- Decisiones pendientes que tomé: <lista>
- Solicitudes de cambio a archivos ajenos: <lista>
```

---

## 2. Flujo de trabajo con worktrees

**El integrador (yo) ejecuta esto, en este orden:**

1. `cd ~/projects/mesas && git fetch && git checkout main && git pull`
2. Crear worktree: `git worktree add ~/projects/mesas-wt/NN-nombre -b feat/tNN-nombre main`
   (o la herramienta de worktrees de OpenCode, que deja el worktree con su propia rama).
3. Asignar la tarea al subagente con el contenido de `docs/tasks/NN-nombre.md` + la base SHA.
4. Al recibir el informe: revisar el diff (`git diff main...feat/tNN-nombre`), leer los archivos
   tocados y contrastar contra "Archivos prohibidos" de la tarea.
5. Ejecutar las verificaciones de integración (T09) sobre la rama del subagente
   (`git worktree` → `vp check`, `vp test`, `vp build`) antes de integrar.
6. Integrar con merge squash: `git checkout main && git merge --squash feat/tNN-nombre && git commit`
   → de ahí el push (con autorización).
7. Aplicar las _solicitudes de cambio_ recibidas.
8. Recién entonces limpiar worktree y rama.

**El subagente no hace los pasos 3 a 8:** entrega SHA + informe y deja su worktree intacto.
