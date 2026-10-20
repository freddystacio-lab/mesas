# 08 · pwa-calidad-accesibilidad

**Ejecutor:** `codex-high` (contrato PWA y configuración compartida) → `free` (recursos PWA, revisión visual, accesibilidad y E2E).
**Motivo:** el coordinador define caché y cambios de configuración; el trabajador implementa y comprueba criterios visibles sin cambiar datos, permisos ni cálculos.
**Separación previa al lanzamiento:** fijar archivos exclusivos por fase y resolver el alcance de capturas en `docs/capturas/`; los arreglos en pantallas prohibidas se solicitan a su dueño. Ningún paquete se instala sin aprobación.
**Condición adicional:** la captura y el E2E del resumen esperan a T07 integrada; no se declara completa la tarjeta antes.

**Fase:** paralela O5 · **Dueño:** subagente · **Agente:** general
**Rama sugerida:** `feat/t08-calidad` · **Worktree:** `~/projects/mesas-wt/08-calidad`
**SHA base:** `main` con T05 y T06 integrados (el integrador lo indica al asignar)
**Depende de:** 05, 06 (07 puede integrarse en paralelo) · **Puerto asignado:** 5188

## Objetivo

Dejar la app lista para el uso real en el local: instalable como PWA, robusta ante cortes de
internet, cómoda con los dedos, accesible y con la suite end-to-end que cubra los flujos críticos.

## Qué hacer

1. **PWA instalable**: `public/manifest.webmanifest` (nombre, íconos, `display: standalone`,
   orientación, color de tema), íconos en `public/icons/**` (tamaños+y maskable),
   `meta` tags en el shell, y registro del service worker **solo en producción** (no en `vp dev`,
   para no cachear código en desarrollo).
2. **Comportamiento sin internet**: banner visible "Sin conexión" cuando se cae la red, y
   mensajes claros cuando una escritura falla (**la app no promete que los datos se guarden si
   no se guardaron**). Sin cola offline en v1 (decisión de producto), pero sin pérdida silenciosa.
3. **Conforte táctil y accesible**: objetivos ≥ 44×44 px, contraste suficiente, foco visible,
   `aria-label` en botones de ícono, estados de carga y deshabilitado claros, orden de tabulación
   lógico, y `prefers-reduced-motion` respetado.
4. **Revisión visual con capturas nuevas** en 390×844 (celular) y 820×1180 (tablet) de: login,
   mapa de mesas, cuenta de una mesa, división, cobro y resumen del día. Busca: desbordes,
   scroll horizontal, texto cortado, jerarquía visual, contraste y elementos que se solapan.
   **No reutilices capturas viejas**: tómalas de verdad en esta rama.
5. **`playwright.config.ts`**: a partir de aquí **el archivo es tuyo** (la versión mínima de T00
   queda bajo tu control). Define proyectos `mobile` (390×844) y `tablet` (820×1180) y un
   `webServer` con `vp dev --port ${PORT:-5173}`. Deja `PORT`/`BASE_URL` configurables por entorno.
6. **Suite E2E de los flujos críticos** (en `tests/e2e/**`, archivos propios `NN-*.spec.ts`):
   - login → elegir local → ver mapa;
   - abrir cuenta → agregar 2 productos con cantidad y nota → verificar total;
   - dividir en 2 con propina → cobrar → cerrar → mesa libre;
   - resumen del día cuadra con la cuenta recién cerrada.
     Debe correr con `vp exec playwright test` (o `npx playwright test`) en verde.
7. Añade el paso de Playwright a CI **solo si es estable en CI**; si no lo es, deja la suite
   documentada para correr local y no rompas el pipeline verde (prioridad: CI verde).

## Archivos permitidos

`playwright.config.ts` (ownership transferido), `public/**`, `src/lib/pwa/**`,
`src/styles/**` (solo tokens/variables y ajustes puntuales; **no reescribas** estilos globales
existentes), `tests/e2e/**`, `pages/_app.*` o layout equivalente **si es necesario** para el
manifest, `.github/workflows/ci.yml` (únicamente para añadir el paso de Playwright, si aplica).

## Archivos prohibidos

`db/schema.ts`, `db/migrations/**`, `db/seed.ts`, `package.json` (salvo que la primera vez
necesites añadir `@playwright/test` como devDependency: **pídelo como solicitud**, no lo
instales sin aprobación), `vite.config.ts`, `env.ts`, `wrangler.jsonc`,
`routes/api/**`, `pages/tables/**`, `pages/orders/**`, `pages/menu/**`, `pages/login/**`,
`pages/reports/**`, `pages/admin/**`, `shared/**`, `src/features/**`.

## Criterios de aceptación

- [ ] La app es instalable desde el navegador (manifest válido, íconos, `standalone`).
- [ ] Al perder internet aparece un aviso y las acciones fallidas lo dicen (sin "guardado" falso).
- [ ] Ninguna pantalla desborda horizontalmente en 390 px ni en 820 px.
- [ ] Todos los botones táctiles miden ≥ 44 px; el foco es visible; hay `aria-label` donde falte.
- [ ] Capturas nuevas de las 6 pantallas clave archivadas en `docs/capturas/` y revisadas.
- [ ] La suite E2E de los 4 flujos críticos pasa en verde en tu worktree.
- [ ] `playwright.config.ts` define los proyectos móvil y tablet.
- [ ] CI sigue en verde (si no puedes añadir Playwright a CI de forma estable, documéntalo).

## Tests que debe pasar

```bash
vp check
vp test
vp build
PORT=5188 BASE_URL=http://localhost:5188 vp exec playwright test
```

Si `vp exec playwright` no está disponible, usa `npx playwright test` y anótalo en el informe.

## Entrega

SHA + informe con: **lista de capturas** (ruta de cada una y qué se verificó), problemas
detectados y corregidos, problemas detectados y **no** corregidos (con motivo), y el resultado
literal de la suite E2E.

## Riesgo conocido

El service worker en producción puede cachear bundles viejos y generar confusión ("la app no
actualiza"). Cachea solo lo mínimo y versiona el cache; si no te da el tiempo, **no instales
service worker**: la PWA instalable sin SW sigue siendo útil y es menos riesgoso. Reporta la
decisión.
