# Mesas

Sistema para manejar las cuentas de las mesas de un restaurante: mapa de mesas, cuentas con productos del menú, división de la cuenta, propina, registro del medio de pago y resumen del día. Montos en pesos chilenos (enteros, sin decimales). No cobra pagos reales.

Stack: [Vite+](https://viteplus.dev) + [Void](https://void.cloud) 1.x (React, D1/SQLite), deploy a la cuenta propia de Cloudflare.

## Requisitos

- WSL Ubuntu con Vite+ (`vp`) instalado.
- Node 24 (fijado en `.node-version`; `vp` lo usa solo).

## Comandos

```bash
vp install                             # instalar dependencias
vp dev                                 # servidor de desarrollo
vp check                               # formato, lint y tipos
vp test                                # tests
vp build                               # build de producción
vp env exec -- npx void prepare        # tipos generados de Void (.void/)
vp env exec -- npx void db seed        # datos de ejemplo en la base local
vp env exec -- npm run test:e2e        # pruebas de navegador (Playwright; PORT=51NN para otro puerto)
```

`npm`, `npx` y `node` van con `vp env exec --` delante para usar Node 24; los comandos `vp` no lo necesitan.

## Variables de entorno

Se declaran en `env.ts`. Los valores locales van en `.env` (no se versiona) y los de producción con `void secret put <NOMBRE>`. Solo las claves `VITE_*` llegan al navegador.

| Variable            | Uso | Dónde se define |
| ------------------- | --- | --------------- |
| _(ninguna todavía)_ |     |                 |

## Documentación

- [`docs/PLAN.md`](docs/PLAN.md): plan aprobado.
- [`docs/tasks/`](docs/tasks/README.md): tareas delegables y reglas comunes.
- [`docs/SESSION_HANDOFF.md`](docs/SESSION_HANDOFF.md): estado actual y siguiente paso.
- [`AGENTS.md`](AGENTS.md): reglas para agentes de IA.
