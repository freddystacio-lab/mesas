# Estado de la sesión

Última actualización: 2026-10-20 · T01 integrada localmente en `main`.

## Hecho

T01 implementada en `/home/freddy/projects/mesas-wt/01-esquema`, desde
`8dd81f4742b86607be090d64743a08dcf0790fd8`. Único trabajador, sin otras tarjetas.
El [informe de T01](tasks/01-esquema-datos-migraciones.md#informe-de-entrega--2026-10-20)
enumera archivos, comandos, decisiones y límites; [PROJECT_CONTEXT](PROJECT_CONTEXT.md)
documenta los contratos para las tareas siguientes.

- `db/schema.ts`: diez tablas de negocio y cuatro de Better Auth; `messages` conservada.
- Nueva migración aditiva `20261020195521_special_invisible_woman.sql` con snapshot/journal;
  migración original intacta. Formato timestamp real de Void aceptado por el coordinador.
- FKs por local/cuenta, cuenta abierta única, CLP enteros y cantidades en milésimas, notas,
  snapshots de precio/producto/categoría, pago único por porción e idempotencia por local.
- `staff.active` permite desactivar personal conservando historial. T02 debe revalidar su
  vigencia en cada petición. Productos/personal referenciados no se borran: se desactivan.
- Seed modular: un local Sucursal, admin público de ejemplo **solo de desarrollo**, mensaje
  del starter y menú vacío para T03. Repetir los módulos no cambia credenciales ni reactiva staff.
- Tres verificadores bajo `db/tests/`: integridad en memoria, D1 local y activación de auth en
  copia temporal. Sin dependencias nuevas, secretos ni datos del proyecto base.

## Verificaciones previas de T01

| Comando                                                                     | Resultado                                                                                                               |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `vp check`                                                                  | OK; formato, lint y tipos.                                                                                              |
| `vp test`                                                                   | OK; 1 smoke.                                                                                                            |
| `vp build`                                                                  | OK.                                                                                                                     |
| `vp env exec -- npx void db generate`                                       | OK; nueva migración válida y luego sin cambios.                                                                         |
| `vp env exec -- npx void db reset`                                          | OK; 2 migraciones, solo D1 nuevo del worktree.                                                                          |
| `vp env exec -- npx void db seed` (dos veces)                               | OK. Este comando resetea antes de sembrar.                                                                              |
| `vp env exec -- node --test --test-isolation=none db/tests/schema.test.mjs` | OK; 17 casos, incluido seed sin reset y login con opciones reales de Void.                                              |
| `vp env exec -- node db/tests/local-integrity.mjs`                          | OK; integridad `ok`, cero FKs rotas y conteos esperados.                                                                |
| `vp env exec -- node db/tests/auth-generation.mjs`                          | OK; auth habilitada solo en `/tmp/mesas-t01-auth-CEHhqu`, sin colisiones ni cambios al historial tras dos generaciones. |

Los tests de esquema tienen comando propio: `vp test` no descubre `db/**` y T01 no modifica
la configuración. No se verificaron UI, endpoints nuevos, concurrencia HTTP ni despliegue.
La copia temporal se conserva para inspección. Los primeros intentos de generación y check
fallaron (parámetro en CHECK y formato); ambos problemas se corrigieron.

## Estado real y siguiente paso

El usuario autorizó el 2026-10-20 integrar localmente T01 y el registro de coordinación.
Fuentes: `facf3cd5ce1f8296ea31781db519f6386fc56425` (entrega T01; implementación `d2c65c6`)
y `8e377b1` (coordinación). Ambas partían de `8dd81f4`.

El coordinador ya revisó el alcance y repitió los comandos de T01 en su worktree aislado:
check sin advertencias, smoke, build, 17 casos de esquema, generación sin cambios,
reset/seed dos veces, integridad local y compatibilidad de auth (dos generaciones en copia
temporal sin cambios del historial). `codex review --base main` terminó sin defectos
accionables. La revisión independiente repitió check, smoke, build y suite de esquema.

T01 y la coordinación se integraron localmente en `main` mediante un commit squash,
conservando el código revisado, el modelo e informe del trabajador y la clasificación vigente.
Las comprobaciones del contenido integrado pasaron (detalle abajo). El SHA de la base para
la siguiente tarjeta se obtiene con `git rev-parse main`; el historial identifica el commit
`feat: integrar esquema de datos y coordinacion de T01`.
Las ramas y el worktree original se conservan para trazabilidad. No hay autorización para
push, PR, deploy ni cambios de secretos; no se inició T02.

T02/T05/T06 aún deben implementar autorización por petición, cambio de contraseña inicial,
inmutabilidad tras pago/cierre, cálculos/redondeos y comprobación de sumas entre filas. Esas
reglas no están garantizadas por las FKs. El menú sigue vacío hasta T03; las mesas son de T04.

Se conserva la observación de T00: `npm audit` reportaba seis vulnerabilidades moderadas en
una dependencia indirecta de desarrollo. No se repitió esa auditoría ni se cambiaron paquetes
en T01; su estado actual no fue revalidado.

## Reparto y siguiente tarjeta

- T01: `codex-xhigh`; integrada localmente en `main`, verificada.
- T02, T05, T06 y T07: núcleo `codex-xhigh`, seguido de pantallas `free` con contrato revisado.
- T03 y T04: completar contrato con `codex-high`, implementar con `free`.
- T08: contrato PWA y configuración compartida con `codex-high`, implementación y pruebas `free`.
- T09: coordinador `codex-high`.

Las fases mixtas requieren reparto preciso de archivos antes de delegar. T03 también depende
de T02 porque consume sus permisos. T08 necesita T07 para completar la revisión del resumen.
La dependencia de T02 ya está integrada: la siguiente tarjeta es T02 (auth, roles y locales).
Esta sesión solo realiza la integración autorizada; no lanza otra tarjeta.

## Comprobaciones de integración

Ejecutadas sobre el contenido integrado en `main`, el 2026-10-20:

| Comando                                                                     | Resultado                                                |
| --------------------------------------------------------------------------- | -------------------------------------------------------- |
| `vp env exec -- npx void prepare`                                           | OK                                                       |
| `vp check`                                                                  | OK, formato/lint/tipos sin advertencias                  |
| `vp test`                                                                   | OK, 1 smoke                                              |
| `vp build`                                                                  | OK                                                       |
| `vp env exec -- node --test --test-isolation=none db/tests/schema.test.mjs` | OK, 17 casos; sin fallos ni omisiones                    |
| `vp env exec -- npx void db generate`                                       | OK, ninguna migración nueva                              |
| `git diff --exit-code feat/t01-esquema -- db`                               | OK, código y migraciones idénticos a la entrega revisada |
| `git diff --check`                                                          | OK                                                       |

Tanda de comprobaciones: aproximadamente medio minuto. El aviso de contraseña incorrecta
corresponde al caso negativo esperado del login. SQLite emite su aviso experimental de Node;
no hubo fallos en los comandos. El ajuste final de documentación solo requiere formato.

No se ejecutó reset ni seed sobre el D1 del proyecto base: esas operaciones ya se verificaron
con datos de ejemplo en el worktree aislado. No se han aplicado migraciones sobre bases
compartidas o remotas. Se conserva la revisión independiente previa sobre el mismo código;
no se repite por reconciliar documentación. UI, endpoints nuevos y deploy siguen fuera de alcance.
