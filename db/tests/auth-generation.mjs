import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), "mesas-t01-auth-"));

// Lista explícita: no copiar .env*, .void, .wrangler, Git ni credenciales.
for (const path of [
  "package.json",
  "package-lock.json",
  ".node-version",
  "tsconfig.json",
  "vite.config.ts",
  "env.ts",
  "db",
  "pages",
  "routes",
  "src",
  "tests",
  "node_modules",
]) {
  if (existsSync(join(root, path)))
    cpSync(join(root, path), join(scratch, path), { recursive: true, verbatimSymlinks: true });
}

function migrationHashes(directory) {
  return Object.fromEntries(
    readdirSync(directory, { recursive: true })
      .filter((name) => /\.(sql|json)$/.test(name))
      .sort((a, b) => a.localeCompare(b))
      .map((name) => [
        name,
        createHash("sha256")
          .update(readFileSync(join(directory, name)))
          .digest("hex"),
      ]),
  );
}

const before = migrationHashes(join(scratch, "db/migrations"));
writeFileSync(
  join(scratch, "auth.ts"),
  'import { defineAuth } from "void/auth";\nexport default defineAuth(({ defaults }) => ({ ...defaults }));\n',
);

// Usa Node/CLI ya instalados, sin npx, instalación, login ni acceso remoto.
for (let attempt = 1; attempt <= 2; attempt++) {
  const result = spawnSync(
    process.execPath,
    [join(scratch, "node_modules/void/dist/cli/cli.mjs"), "db", "generate"],
    { cwd: scratch, encoding: "utf8", env: { PATH: process.env.PATH, CI: "true" } },
  );
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  assert.equal(result.status, 0, `Generación con auth activa, intento ${attempt}`);
  assert.deepEqual(
    migrationHashes(join(scratch, "db/migrations")),
    before,
    "Auth activa cambió el historial o generó una migración redundante",
  );
}
assert.ok(existsSync(join(scratch, ".void/better-auth-schema.ts")), "Void no activó auth");
const drizzleConfig = JSON.parse(readFileSync(join(scratch, ".void/drizzle.config.json"), "utf8"));
assert.ok(
  drizzleConfig.schema.some((path) => path.endsWith(".void/better-auth-schema.ts")),
  "Falta el esquema adicional de auth",
);
assert.ok(
  drizzleConfig.schema.some((path) => path.endsWith("db/schema.ts")),
  "Falta el esquema explícito de la app",
);
console.log(
  JSON.stringify(
    {
      scratch,
      authEnabled: true,
      generatesAdditionalSchema: true,
      attempts: 2,
      migrationHistoryUnchanged: true,
    },
    null,
    2,
  ),
);
