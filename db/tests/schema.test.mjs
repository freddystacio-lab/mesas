import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import Database from "better-sqlite3";
import { betterAuth } from "better-auth";
import { getAuthTables } from "better-auth/db";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { getTableConfig } from "void/schema-d1";
import { createJiti } from "jiti";
import * as schema from "../schema.ts";

const migrationsDir = new URL("../migrations/", import.meta.url);
const migrationNames = readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql"))
  .sort();
const jiti = createJiti(import.meta.url, { fsCache: false, moduleCache: false });
const { default: seed } = await jiti.import(new URL("../seed.ts", import.meta.url).pathname);
const { DEVELOPMENT_ADMIN } = await jiti.import(
  new URL("../seed/auth.ts", import.meta.url).pathname,
);
const { resolveVoidAuthOptions } = await import(
  new URL("./runtime/better-auth.mjs", import.meta.resolve("void"))
);

function open(t, migrate = true) {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");
  t.after(() => sqlite.close());
  if (migrate)
    for (const name of migrationNames)
      sqlite.exec(readFileSync(new URL(name, migrationsDir), "utf8"));
  return sqlite;
}

function insert(sqlite, table, row) {
  const columns = Object.keys(row)
    .map((name) => `"${name}"`)
    .join(", ");
  return sqlite
    .prepare(
      `INSERT INTO "${table}" (${columns}) VALUES (${Object.keys(row)
        .map(() => "?")
        .join(", ")})`,
    )
    .run(...Object.values(row));
}

function fixture(t) {
  const sqlite = open(t);
  for (const n of [1, 2, 3]) {
    insert(sqlite, "venues", { id: `v${n}`, name: `Sucursal ${n}` });
    insert(sqlite, "user", {
      id: `u${n}`,
      name: "Ejemplo",
      email: `u${n}@mesas.invalid`,
      emailVerified: 0,
      createdAt: 0,
      updatedAt: 0,
    });
    insert(sqlite, "staff", { user_id: `u${n}`, venue_id: `v${n}`, role: "admin" });
    insert(sqlite, "tables", { id: `t${n}`, venue_id: `v${n}`, label: "Mesa 1" });
    insert(sqlite, "categories", { id: `c${n}`, venue_id: `v${n}`, name: "Categoría" });
    insert(sqlite, "products", {
      id: `p${n}`,
      venue_id: `v${n}`,
      category_id: `c${n}`,
      name: "Producto",
      price_clp: 3450,
    });
    insert(sqlite, "orders", {
      id: `o${n}`,
      venue_id: `v${n}`,
      table_id: `t${n}`,
      opened_by: `u${n}`,
    });
    insert(sqlite, "order_items", {
      id: `i${n}`,
      venue_id: `v${n}`,
      order_id: `o${n}`,
      product_id: `p${n}`,
      product_name: "Producto",
      category_id: `c${n}`,
      category_name: "Categoría",
      unit_price_clp: 3450,
      qty_milli: 1000,
    });
    insert(sqlite, "splits", {
      id: `s${n}`,
      venue_id: `v${n}`,
      order_id: `o${n}`,
      kind: "igual",
      parts: 2,
      part_number: 1,
      subtotal_clp: 1725,
    });
  }
  return sqlite;
}

function pay(sqlite, overrides = {}) {
  return insert(sqlite, "payments", {
    id: "pay1",
    venue_id: "v1",
    order_id: "o1",
    split_id: "s1",
    request_id: "req1",
    method: "efectivo",
    amount_clp: 1725,
    user_id: "u1",
    ...overrides,
  });
}

void test("migraciones: orden numérico = lexicográfico = journal; quince tablas", (t) => {
  const numeric = [...migrationNames].sort(
    (a, b) => Number(a.split("_")[0]) - Number(b.split("_")[0]),
  );
  assert.deepEqual(migrationNames, numeric);
  assert.ok(migrationNames.every((name) => /^\d{14}_.+\.sql$/.test(name)));
  const journal = JSON.parse(readFileSync(new URL("meta/_journal.json", migrationsDir), "utf8"));
  assert.deepEqual(
    journal.entries.map((entry) => `${entry.tag}.sql`),
    migrationNames,
  );
  assert.deepEqual(
    journal.entries.map((entry) => entry.idx),
    [0, 1],
  );
  const sqlite = open(t);
  const names = sqlite
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all()
    .map((row) => row.name);
  assert.deepEqual(names, [
    "account",
    "categories",
    "messages",
    "order_items",
    "orders",
    "payments",
    "products",
    "session",
    "split_items",
    "splits",
    "staff",
    "tables",
    "user",
    "venues",
    "verification",
  ]);
  assert.deepEqual(sqlite.pragma("foreign_key_check"), []);
  assert.deepEqual(sqlite.pragma("integrity_check"), [{ integrity_check: "ok" }]);
});

void test("migración aditiva conserva filas y estructura de messages", (t) => {
  const sqlite = open(t, false);
  sqlite.exec(readFileSync(new URL(migrationNames[0], migrationsDir), "utf8"));
  insert(sqlite, "messages", { id: 42, text: "Mensaje previo", created_at: "2026-10-20 12:00:00" });
  const before = sqlite.pragma("table_info(messages)");
  for (const name of migrationNames.slice(1)) {
    const sql = readFileSync(new URL(name, migrationsDir), "utf8");
    assert.doesNotMatch(sql, /\b(DROP|ALTER|DELETE|UPDATE)\s+(?:TABLE\s+)?[`"]?messages\b/i);
    sqlite.exec(sql);
  }
  assert.deepEqual(sqlite.pragma("table_info(messages)"), before);
  assert.deepEqual(sqlite.prepare("SELECT * FROM messages").all(), [
    { id: 42, text: "Mensaje previo", created_at: "2026-10-20 12:00:00" },
  ]);
  insert(sqlite, "messages", { text: "Mensaje nuevo" });
  assert.equal(sqlite.prepare("SELECT max(id) AS id FROM messages").get().id, 43);
});

void test("SQL aplicado coincide con columnas, índices, UNIQUE, CHECK y FKs de Drizzle", (t) => {
  const sqlite = open(t);
  for (const table of Object.values(schema)) {
    const config = getTableConfig(table);
    const actualColumns = sqlite.pragma(`table_info("${config.name}")`);
    assert.deepEqual(
      actualColumns.map((column) => column.name),
      config.columns.map((column) => column.name),
    );
    for (const column of config.columns) {
      const actual = actualColumns.find((item) => item.name === column.name);
      assert.equal(
        actual.type.toLowerCase(),
        column.getSQLType(),
        `${config.name}.${column.name}: tipo`,
      );
      assert.equal(
        actual.notnull,
        Number(column.notNull),
        `${config.name}.${column.name}: NOT NULL`,
      );
    }
    const indexes = sqlite.pragma(`index_list("${config.name}")`);
    const constraints = [
      ...config.uniqueConstraints.map((constraint) => ({
        name: constraint.name,
        unique: true,
        columns: constraint.columns,
      })),
      ...config.indexes.map(({ config: index }) => index),
      ...config.columns
        .filter((column) => column.isUnique)
        .map((column) => ({ name: column.uniqueName, unique: true, columns: [column] })),
    ];
    for (const constraint of constraints) {
      const actual = indexes.find((index) => index.name === constraint.name);
      assert.ok(actual, `${config.name}: falta índice ${constraint.name}`);
      assert.equal(actual.unique, Number(constraint.unique));
      assert.deepEqual(
        sqlite.pragma(`index_info("${actual.name}")`).map((column) => column.name),
        constraint.columns.map((column) => column.name),
      );
    }
    const actualFks = Object.groupBy(
      sqlite.pragma(`foreign_key_list("${config.name}")`),
      (fk) => fk.id,
    );
    assert.equal(
      Object.keys(actualFks).length,
      config.foreignKeys.length,
      `${config.name}: número FKs`,
    );
    for (const foreignKey of config.foreignKeys) {
      const reference = foreignKey.reference();
      assert.ok(
        Object.values(actualFks).some(
          (rows) =>
            rows[0].table === getTableConfig(reference.foreignTable).name &&
            rows[0].on_delete.toLowerCase() === foreignKey.onDelete &&
            JSON.stringify(rows.map((row) => row.from)) ===
              JSON.stringify(reference.columns.map((column) => column.name)) &&
            JSON.stringify(rows.map((row) => row.to)) ===
              JSON.stringify(reference.foreignColumns.map((column) => column.name)),
        ),
        `${config.name}: FK ${foreignKey.getName()}`,
      );
    }
    const ddl = sqlite
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(config.name).sql;
    for (const constraint of config.checks)
      assert.ok(ddl.includes(`"${constraint.name}" CHECK`), constraint.name);
  }
});

void test("auth coincide con nombres y campos oficiales de Better Auth instalado", (t) => {
  const sqlite = open(t);
  const official = getAuthTables({ emailAndPassword: { enabled: true } });
  for (const table of Object.values(official)) {
    const columns = sqlite.pragma(`table_info("${table.modelName}")`);
    assert.deepEqual(
      columns.map((column) => column.name).sort(),
      [
        "id",
        ...Object.entries(table.fields).map(([name, field]) => field.fieldName ?? name),
      ].sort(),
    );
    for (const [name, field] of Object.entries(table.fields)) {
      const column = columns.find((column) => column.name === (field.fieldName ?? name));
      assert.equal(
        column.type,
        ["date", "boolean", "number"].includes(field.type) ? "INTEGER" : "TEXT",
      );
      assert.equal(column.notnull, field.required === false ? 0 : 1);
    }
  }
});

void test("una cuenta abierta por mesa, con reapertura tras cierre y mesas en tres locales", (t) => {
  const sqlite = fixture(t);
  assert.throws(
    () =>
      insert(sqlite, "orders", {
        id: "duplicate",
        venue_id: "v1",
        table_id: "t1",
        opened_by: "u1",
      }),
    /UNIQUE/,
  );
  sqlite.exec(
    "UPDATE orders SET status = 'cerrada', closed_at = opened_at, closed_by = 'u1' WHERE id = 'o1'",
  );
  insert(sqlite, "orders", { id: "new", venue_id: "v1", table_id: "t1", opened_by: "u1" });
  assert.equal(
    sqlite.prepare("SELECT count(*) AS n FROM orders WHERE status = 'abierta'").get().n,
    3,
  );
  assert.throws(
    () =>
      sqlite.exec(
        "UPDATE orders SET status = 'abierta', closed_at = NULL, closed_by = NULL WHERE id = 'o1'",
      ),
    /UNIQUE/,
  );
});

void test("FKs rechazan referencias a locales ajenos en todas las relaciones de negocio", (t) => {
  const sqlite = fixture(t);
  const invalidUpdates = [
    "UPDATE products SET category_id = 'c2' WHERE id = 'p1'",
    "UPDATE orders SET table_id = 't2' WHERE id = 'o1'",
    "UPDATE orders SET opened_by = 'u2' WHERE id = 'o1'",
    "UPDATE order_items SET order_id = 'o2' WHERE id = 'i1'",
    "UPDATE order_items SET product_id = 'p2' WHERE id = 'i1'",
    "UPDATE order_items SET category_id = 'c2' WHERE id = 'i1'",
    "UPDATE splits SET order_id = 'o2' WHERE id = 's1'",
  ];
  for (const query of invalidUpdates) assert.throws(() => sqlite.exec(query), /FOREIGN KEY/, query);
  assert.throws(() => pay(sqlite, { split_id: "s2" }), /FOREIGN KEY/);
  assert.throws(() => pay(sqlite, { user_id: "u2" }), /FOREIGN KEY/);
  assert.deepEqual(sqlite.pragma("foreign_key_check"), []);
});

void test("split_items vincula ítem y porción de la misma cuenta y local", (t) => {
  const sqlite = fixture(t);
  const valid = {
    venue_id: "v1",
    order_id: "o1",
    split_id: "s1",
    order_item_id: "i1",
    qty_milli: 500,
  };
  assert.throws(
    () => insert(sqlite, "split_items", { ...valid, order_item_id: "i2" }),
    /FOREIGN KEY/,
  );
  insert(sqlite, "orders", {
    id: "other",
    venue_id: "v1",
    table_id: "t1",
    opened_by: "u1",
    status: "cerrada",
    closed_by: "u1",
    opened_at: 0,
    closed_at: 1,
  });
  insert(sqlite, "splits", {
    id: "other-split",
    venue_id: "v1",
    order_id: "other",
    kind: "igual",
    parts: 1,
    part_number: 1,
    subtotal_clp: 0,
  });
  assert.throws(
    () => insert(sqlite, "split_items", { ...valid, split_id: "other-split" }),
    /FOREIGN KEY/,
  );
  assert.throws(() => pay(sqlite, { split_id: "other-split" }), /FOREIGN KEY/);
  insert(sqlite, "split_items", valid);
  assert.throws(() => insert(sqlite, "split_items", valid), /UNIQUE/);
});

void test("todos los montos rechazan negativos, fracciones, texto y enteros inseguros", (t) => {
  const sqlite = fixture(t);
  pay(sqlite);
  for (const [table, column] of [
    ["products", "price_clp"],
    ["order_items", "unit_price_clp"],
    ["splits", "subtotal_clp"],
    ["splits", "tip_clp"],
    ["payments", "amount_clp"],
    ["payments", "tip_clp"],
  ]) {
    for (const invalid of [-1, 1.5, "inválido", 9007199254740992])
      assert.throws(
        () => sqlite.prepare(`UPDATE "${table}" SET "${column}" = ?`).run(invalid),
        /CHECK/,
        `${table}.${column}: ${invalid}`,
      );
  }
});

void test("cantidades en milésimas: acepta 500, rechaza cero y fracciones de milésima", (t) => {
  const sqlite = fixture(t);
  insert(sqlite, "split_items", {
    venue_id: "v1",
    order_id: "o1",
    split_id: "s1",
    order_item_id: "i1",
    qty_milli: 500,
  });
  sqlite.exec("UPDATE order_items SET qty_milli = 500 WHERE id = 'i1'");
  assert.equal(
    sqlite.prepare("SELECT qty_milli FROM order_items WHERE id = 'i1'").get().qty_milli,
    500,
  );
  for (const table of ["order_items", "split_items"])
    for (const invalid of [0, -1, 0.5, "x", 9007199254740992])
      assert.throws(
        () => sqlite.prepare(`UPDATE "${table}" SET qty_milli = ?`).run(invalid),
        /CHECK/,
      );
});

void test("notas de cuenta e ítem admiten 200 caracteres y rechazan 201", (t) => {
  const sqlite = fixture(t);
  for (const table of ["orders", "order_items"]) {
    sqlite.prepare(`UPDATE "${table}" SET notes = ?`).run("á".repeat(200));
    assert.throws(
      () => sqlite.prepare(`UPDATE "${table}" SET notes = ?`).run("á".repeat(201)),
      /CHECK/,
    );
  }
});

void test("valida roles, estados, medio de pago, comensales, partes, booleanos y corte", (t) => {
  const sqlite = fixture(t);
  pay(sqlite);
  for (const query of [
    "UPDATE staff SET role = 'superadmin'",
    "UPDATE orders SET status = 'anulada'",
    "UPDATE orders SET guests_count = 0",
    "UPDATE orders SET guests_count = 1.5",
    "UPDATE splits SET kind = 'mixta'",
    "UPDATE splits SET status = 'otro'",
    "UPDATE splits SET parts = 0",
    "UPDATE splits SET part_number = 3",
    "UPDATE payments SET method = 'crypto'",
    "UPDATE payments SET request_id = ' '",
    "UPDATE payments SET tip_clp = amount_clp + 1",
    "UPDATE staff SET active = 2",
    "UPDATE products SET active = 2",
    "UPDATE tables SET active = -1",
    "UPDATE venues SET day_cutoff_minutes = 1440",
    "UPDATE categories SET name = ' '",
    "UPDATE products SET name = ' '",
  ])
    assert.throws(() => sqlite.exec(query), /CHECK/, query);
  assert.throws(
    () => insert(sqlite, "staff", { user_id: "u1", venue_id: "v1", role: "mesero" }),
    /UNIQUE/,
  );
  assert.throws(() => sqlite.exec("UPDATE orders SET status = 'cerrada' WHERE id = 'o1'"), /CHECK/);
  assert.throws(
    () =>
      sqlite.exec(
        "UPDATE orders SET status = 'cerrada', closed_by = 'u1', closed_at = opened_at - 1 WHERE id = 'o1'",
      ),
    /CHECK/,
  );
});

void test("pagos: requestId único por local y un solo pago completo por porción", (t) => {
  const sqlite = fixture(t);
  pay(sqlite);
  assert.throws(() => pay(sqlite, { id: "retry" }), /UNIQUE/);
  assert.throws(() => pay(sqlite, { id: "double", request_id: "different" }), /UNIQUE/);
  insert(sqlite, "splits", {
    id: "second",
    venue_id: "v1",
    order_id: "o1",
    kind: "igual",
    parts: 2,
    part_number: 2,
    subtotal_clp: 1725,
  });
  assert.throws(() => pay(sqlite, { id: "duplicate-request", split_id: "second" }), /UNIQUE/);
  pay(sqlite, { id: "valid-second", split_id: "second", request_id: "req2" });
  pay(sqlite, { id: "other-venue", venue_id: "v2", order_id: "o2", split_id: "s2", user_id: "u2" });
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM payments").get().n, 3);
});

void test("el histórico conserva precio, nombre y categoría al editar el menú", (t) => {
  const sqlite = fixture(t);
  sqlite.exec(
    "UPDATE products SET name = 'Nuevo nombre', price_clp = 9999 WHERE id = 'p1'; UPDATE categories SET name = 'Otra categoría' WHERE id = 'c1'",
  );
  assert.deepEqual(
    sqlite
      .prepare(
        "SELECT product_name, unit_price_clp, category_name FROM order_items WHERE id = 'i1'",
      )
      .get(),
    { product_name: "Producto", unit_price_clp: 3450, category_name: "Categoría" },
  );
});

void test("RESTRICT conserva histórico y staff puede desactivarse", (t) => {
  const sqlite = fixture(t);
  pay(sqlite);
  for (const table of [
    "venues",
    "tables",
    "categories",
    "products",
    "staff",
    "orders",
    "splits",
    "user",
  ])
    assert.throws(() => sqlite.exec(`DELETE FROM "${table}"`), /FOREIGN KEY/, table);
  sqlite.exec("UPDATE staff SET active = 0 WHERE user_id = 'u1' AND venue_id = 'v1'");
  assert.equal(sqlite.prepare("SELECT active FROM staff WHERE user_id = 'u1'").get().active, 0);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM payments").get().n, 1);
});

void test("CASCADE solo en asignaciones de porción eliminable y tablas auxiliares de auth", (t) => {
  const sqlite = fixture(t);
  insert(sqlite, "split_items", {
    venue_id: "v1",
    order_id: "o1",
    split_id: "s1",
    order_item_id: "i1",
    qty_milli: 500,
  });
  sqlite.exec("DELETE FROM splits WHERE id = 's1'");
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM split_items").get().n, 0);
  insert(sqlite, "user", {
    id: "unassigned",
    name: "Ejemplo",
    email: "unassigned@mesas.invalid",
    emailVerified: 0,
    createdAt: 0,
    updatedAt: 0,
  });
  insert(sqlite, "session", {
    id: "session",
    userId: "unassigned",
    token: "dummy-session",
    expiresAt: 1,
    createdAt: 0,
    updatedAt: 0,
  });
  insert(sqlite, "account", {
    id: "account",
    userId: "unassigned",
    accountId: "unassigned",
    providerId: "credential",
    createdAt: 0,
    updatedAt: 0,
  });
  sqlite.exec("DELETE FROM user WHERE id = 'unassigned'");
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM session").get().n, 0);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM account").get().n, 0);
});

void test("seed repetido no duplica datos ni cambia contraseña o reactiva staff", async (t) => {
  const sqlite = open(t);
  const context = { dialect: "sqlite", db: drizzle(sqlite, { schema }), schema };
  insert(sqlite, "messages", { id: 99, text: "Dato preexistente" });
  await seed(context);
  const account = sqlite.prepare("SELECT * FROM account").get();
  sqlite.exec("UPDATE staff SET active = 0");
  await seed(context);
  for (const table of ["venues", "user", "staff", "account"])
    assert.equal(sqlite.prepare(`SELECT count(*) AS n FROM "${table}"`).get().n, 1);
  for (const table of ["categories", "products", "orders", "payments"])
    assert.equal(sqlite.prepare(`SELECT count(*) AS n FROM "${table}"`).get().n, 0);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM messages").get().n, 2);
  assert.deepEqual(sqlite.prepare("SELECT * FROM account").get(), account);
  assert.equal(sqlite.prepare("SELECT active FROM staff").get().active, 0);
  assert.deepEqual(sqlite.pragma("foreign_key_check"), []);
});

void test("admin sembrado inicia sesión con opciones reales de Void y crea una sesión válida", async (t) => {
  const sqlite = open(t);
  const db = drizzle(sqlite, { schema });
  await seed({ dialect: "sqlite", db, schema });
  const options = await resolveVoidAuthOptions(
    new Request("http://localhost:5181/api/auth"),
    {},
    { dialect: "sqlite", providers: ["email"], dev: true },
    drizzleAdapter(db, {
      provider: "sqlite",
      schema: {
        user: schema.userTable,
        session: schema.sessionTable,
        account: schema.accountTable,
        verification: schema.verificationTable,
      },
    }),
  );
  const auth = betterAuth(options);
  const result = await auth.api.signInEmail({
    body: { email: DEVELOPMENT_ADMIN.email, password: DEVELOPMENT_ADMIN.password },
  });
  assert.equal(result.user.id, DEVELOPMENT_ADMIN.id);
  assert.equal(sqlite.prepare("SELECT userId FROM session").get().userId, DEVELOPMENT_ADMIN.id);
  await assert.rejects(() =>
    auth.api.signInEmail({
      body: { email: DEVELOPMENT_ADMIN.email, password: "incorrecta-de-ejemplo" },
    }),
  );
  assert.deepEqual(sqlite.pragma("foreign_key_check"), []);
});
