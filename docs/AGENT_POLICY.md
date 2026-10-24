# Política local de coordinación de Mesas

Fecha: 2026-10-24. Esta política aplica solo a Mesas y sigue la cascada autorizada por
el usuario. Fuente normativa: [AGENTS.md](../AGENTS.md#coordinación-exclusiva-de-mesas).

## Selección por rol

Si existe `~/projects/bench-modelos/resultados/ultimo.md` y tiene menos de 14 días,
elegir para cada rol el mejor modelo disponible según sus resultados. No usar como
implementador un modelo marcado «modificó tests». El revisor crítico debe ser de otro
proveedor. Si el benchmark falta o venció, usar la cascada siguiente.

| Escalón | Proveedor/modelo                           | Condición                                               |
| ------- | ------------------------------------------ | ------------------------------------------------------- |
| 1       | OpenCode Zen                               | Modelo gratis vigente del catálogo                      |
| 2       | NVIDIA NIM                                 | Autenticación NVIDIA y modelo gratuito disponible       |
| 3       | Kilo `kilo/kilo-auto/free`                 | Gateway gratuito disponible                             |
| 4       | Requesty                                   | Credencial y modelo gratuito presentes en el catálogo   |
| 5       | Google AI Studio `google/gemini-3.5-flash` | Autenticación Google y gratuidad vigente                |
| 6       | Z.AI GLM-4.7-Flash                         | Credencial y modelo gratuito presentes en el catálogo   |
| 7       | OpenRouter                                 | ID terminado en `:free` y gratuidad vigente             |
| 8       | Codex Luna `economico`                     | Automático solo tras agotar 1–7 y con cuota Codex >30 % |

Groq no sirve como trabajador y queda excluido. No inventar identificadores ni precios.
Requesty y Z.AI tienen credenciales guardadas, pero el catálogo consultado el 2026-10-24
no mostró un modelo Requesty ni Z.AI GLM-4.7-Flash directo; saltar esos escalones hasta
que el modelo exacto aparezca disponible y gratuito. No usar Groq como alternativa.

## Lanzamiento y relevo

Los trabajadores OpenCode siempre usan TUI interactiva en su pane Herdr:
`herdr agent start --kind opencode`, fijar modelo con `ctrl+x m` y comprobar el pie
antes de enviar la tarea. No lanzar trabajadores con `opencode run`. Verificar
`opencode auth list`, catálogo y gratuidad actual justo antes de cada cambio de escalón.
Pi solo sustituye al programa OpenCode si este falla, respetando proveedor y modelo activos.

Cada cambio de trabajador guarda WIP local, actualiza la sección Relevo de la tarjeta
(máximo 15 líneas) y reutiliza el mismo worktree. Cierra trabajadores aceptados y sus
servidores. Un trabajador recibe un prompt corto, revisa solo código y fixtures
sintéticos y nunca recibe credenciales, secretos ni datos reales.

Codex Luna no requiere otro permiso cuando se cumplen sus dos condiciones: escalones
gratuitos 1–7 agotados y cuota Codex sobre 30 %. Anotar en la tarjeta fecha, motivo,
escalones agotados y saldo; informar su uso al final del turno. Si la cuota no supera
30 %, detener delegaciones y documentar la espera.

Las tareas críticas requieren pruebas de dinero/permisos/aislamiento y revisión
independiente de otro proveedor gratuito cuando aún exista un escalón gratuito. No
repetir suites aceptadas salvo que el código cambie o la evidencia sea incompleta.

## Límites y privacidad

La configuración del proyecto vive en `opencode.json`; no cambiar archivos globales.
El catálogo gratis puede cambiar, por lo que se verifica en cada uso. Nunca alterar
identidades o precios para hacer pasar un modelo por gratis. Los datos enviados a
proveedores gratuitos pueden usarse para entrenar: solo código y fixtures sintéticos.

La validación previa cubrió los IDs y perfiles entonces vigentes; no prueba gratuidad ni
disponibilidad de los nuevos modelos. Los detalles históricos siguen en Git y en
[OPENCODE_MIMO_ADOPTION](audits/OPENCODE_MIMO_ADOPTION.md).
