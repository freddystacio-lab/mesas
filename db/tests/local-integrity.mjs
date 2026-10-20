import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

// Ruta relativa a ESTE worktree; nunca busca bases en el proyecto base ni en remoto.
const directory = new URL("../../.void/v3/d1/miniflare-D1DatabaseObject/", import.meta.url);
const files = readdirSync(directory).filter((name) => name.endsWith(".sqlite"));
assert.equal(files.length, 1, "Se esperaba un único D1 nuevo en el worktree de T01");
const sqlite = new Database(fileURLToPath(new URL(files[0], directory)), {
  readonly: true,
  fileMustExist: true,
});
try {
  const foreignKeys = sqlite.pragma("foreign_key_check");
  const integrity = sqlite.pragma("integrity_check");
  assert.deepEqual(foreignKeys, []);
  assert.deepEqual(integrity, [{ integrity_check: "ok" }]);
  const migrations = sqlite
    .prepare("SELECT name FROM _void_migrations ORDER BY name")
    .all()
    .map((row) => row.name);
  const expected = readdirSync(new URL("../migrations/", import.meta.url))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  assert.deepEqual(migrations, expected);
  const counts = {};
  for (const table of ["venues", "user", "account", "staff", "messages", "categories", "products"])
    counts[table] = sqlite.prepare(`SELECT count(*) AS n FROM "${table}"`).get().n;
  assert.deepEqual(counts, {
    venues: 1,
    user: 1,
    account: 1,
    staff: 1,
    messages: 1,
    categories: 0,
    products: 0,
  });
  assert.equal(sqlite.prepare("SELECT active FROM staff").get().active, 1);
  console.log(
    JSON.stringify(
      {
        database: fileURLToPath(new URL(files[0], directory)),
        integrity,
        foreignKeys,
        migrations,
        counts,
      },
      null,
      2,
    ),
  );
} finally {
  sqlite.close();
}
