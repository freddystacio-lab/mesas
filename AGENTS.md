# Mesas: reglas para agentes

Antes de trabajar, lee `docs/SESSION_HANDOFF.md` (estado actual) y `docs/tasks/README.md` (reglas comunes, correcciones por Void 1.1.12 y reparto de archivos). El plan aprobado está en `docs/PLAN.md`.

- Toma una sola tarjeta de `docs/tasks/` por sesión y respeta sus archivos permitidos y prohibidos.
- Montos solo como enteros en CLP; nunca `float` en dinero.
- Toda lectura y escritura se filtra por el local (`venue_id`) verificado en el servidor.
- Antes de entregar: `vp check`, `vp test` y `vp build` en verde.
- No hagas push, PR, merge, deploy ni cambies secretos sin autorización explícita del usuario.
- Al cerrar una sesión con cambios, actualiza `docs/SESSION_HANDOFF.md`.

## Coordinación exclusiva de Mesas

Esta excepción local fue solicitada por el usuario y prevalece sobre el reparto de
modelos de las skills globales y las etiquetas antiguas de las tarjetas. No modifica
las reglas de ningún otro proyecto. Detalle operativo: `docs/AGENT_POLICY.md`.

- Coordinador: GPT-6-Luna `medium` (configuración base de Codex). No cambiar su modelo ni esfuerzo automáticamente.
- Los trabajadores y revisores usan primero proveedores/modelos gratuitos, en este
  orden: OpenCode Zen → NVIDIA NIM → Kilo → Requesty → Google AI Studio → Z.AI
  GLM-4.7-Flash → OpenRouter `:free`. Si todos están agotados, Codex Luna
  `economico` es el escalón 8 automático, sin pedir otro OK, solo con cuota de Codex
  superior al 30 %. Anotar en la tarjeta fecha, escalones agotados y saldo; informarlo
  al final del turno. Groq no se usa como trabajador.
- Elegir el modelo por rol desde `~/projects/bench-modelos/resultados/ultimo.md` cuando
  exista y sea reciente; si falta o está vencido, seguir la cascada anterior. Verificar
  catálogo, gratuidad y modelo efectivo. Saltar un proveedor si falta autenticación,
  modelo disponible o gratuidad confirmada; no inventar IDs ni precios. Requesty y Z.AI
  requieren credencial presente; para GLM-4.7-Flash esperar a que aparezca en catálogo.
  Pi puede trabajar si OpenCode falla como programa, usando el proveedor activo.
- `opencode.json` es configuración de este repo; no editar `~/.config/opencode` ni
  las skills globales para cumplir esta política. No usar datos reales, secretos ni
  credenciales con modelos gratuitos.
- Antes de delegar, iniciar OpenCode interactivo con `herdr agent start --kind opencode`,
  fijar el modelo con `ctrl+x m` y verificarlo en el pie del panel antes de enviar la
  tarea. Para cada relevo, guardar WIP local y actualizar la sección Relevo de la tarjeta.
- El coordinador prepara alcance/contratos, verifica evidencia y entrega. Un fallo
  recibe correcciones concretas; al segundo fallo se guarda WIP y se avanza al siguiente
  proveedor de la cascada. No saltar silenciosamente escalones ni subir el esfuerzo del
  coordinador automáticamente.
- Las partes críticas conservan pruebas de dinero/permisos/aislamiento/integridad y
  revisión independiente, preferentemente con el otro modelo gratuito. Ser gratis
  no equivale a estar verificado; no integrar un fallo o una revisión pendiente.
- Una tarjeta por sesión, un dueño por worktree. Un trabajador por defecto; máximo dos
  solo con trabajo autorizado independiente y archivos/estado separados. Cada worktree
  debe contener esta configuración y sus propias dependencias instaladas con `vp install`.
- Solo código y fixtures sintéticos autorizados; nunca credenciales, datos reales ni
  estado de producción para los modelos. Temporales en `.tmp/`, ignorado por Git.
- No repetir verificaciones ya respaldadas por evidencia salvo cambio/fallo que lo
  justifique. Checks finales del proyecto obligatorios. Cerrar trabajadores y servidores
  al terminar; documentar qué queda activo si la cuota del coordinador obliga a esperar.
- Cambios de proveedor/modelo con costo, dependencias nuevas y acciones externas siguen
  requiriendo autorización. Resolver lo local y reversible sin consultar cada paso.
  Cada integración a main/push/PR/merge/deploy requiere OK explícito para esa entrega.

<!--injected-by-void-v1.1.12-->

## Void

- This project uses [Void](https://void.cloud), a full-stack Vite framework for Cloudflare Workers with file-based API routing, server-rendered pages, and typed backend services.
- Use Void's CLI and typed APIs. Before working with Void, read the relevant Markdown docs in `node_modules/void/docs/`; start with `guide/quickstart.md` for setup and `reference/cli.md` for commands.

<!--/injected-by-void-->
