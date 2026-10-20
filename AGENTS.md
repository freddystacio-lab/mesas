# Mesas: reglas para agentes

Antes de trabajar, lee `docs/SESSION_HANDOFF.md` (estado actual) y `docs/tasks/README.md` (reglas comunes, correcciones por Void 1.1.12 y reparto de archivos). El plan aprobado está en `docs/PLAN.md`.

- Toma una sola tarjeta de `docs/tasks/` por sesión y respeta sus archivos permitidos y prohibidos.
- Montos solo como enteros en CLP; nunca `float` en dinero.
- Toda lectura y escritura se filtra por el local (`venue_id`) verificado en el servidor.
- Antes de entregar: `vp check`, `vp test` y `vp build` en verde.
- No hagas push, PR, merge, deploy ni cambies secretos sin autorización explícita del usuario.
- Al cerrar una sesión con cambios, actualiza `docs/SESSION_HANDOFF.md`.

<!--injected-by-void-v1.1.12-->

## Void

- This project uses [Void](https://void.cloud), a full-stack Vite framework for Cloudflare Workers with file-based API routing, server-rendered pages, and typed backend services.
- Use Void's CLI and typed APIs. Before working with Void, read the relevant Markdown docs in `node_modules/void/docs/`; start with `guide/quickstart.md` for setup and `reference/cli.md` for commands.

<!--/injected-by-void-->
