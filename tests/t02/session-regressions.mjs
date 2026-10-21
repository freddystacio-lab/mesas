import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { Miniflare, Log, LogLevel, convertV4MiniflareOptions } from "miniflare";
import { hashPassword } from "better-auth/crypto";

// Worker compilado real, middleware real Void y dos D1 sintéticos nuevos de ESTE worktree.
// El segundo conserva lecturas antiguas; las escrituras siguen llegando al primario.
// No representa una réplica Cloudflare desplegada: controla la selección de binding local.
const root = fileURLToPath(new URL("../../", import.meta.url));
const scratch = mkdtempSync(join(root, ".void/t02-session-regressions-"));
writeFileSync(
  join(scratch, "entry.mjs"),
  `
import App from "../../dist/ssr/index.js";
export default {
  async fetch(request, env, ctx) {
    let primary = 0;
    let unconstrained = 0;
    const binding = new Proxy(env.DB, {
      get(target, prop) {
        if (prop === "withSession") return (constraint) => {
          if (constraint === "first-primary") {
            primary++;
            return target.withSession("first-primary");
          }
          unconstrained++;
          const writer = target.withSession("first-primary");
          const reader = env.LAGGING_DB.withSession("first-primary");
          return {
            prepare(sql) { return /^\\s*select\\b/i.test(sql) ? reader.prepare(sql) : writer.prepare(sql); },
            batch(statements) { return writer.batch(statements); },
            getBookmark() { return writer.getBookmark(); },
          };
        };
        const value = Reflect.get(target, prop);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const response = await new App(ctx, { ...env, DB: binding }).fetch(request);
    const headers = new Headers(response.headers);
    headers.set("x-t02-primary", String(primary));
    headers.set("x-t02-unconstrained", String(unconstrained));
    return new Response(response.body, { status: response.status, headers });
  },
};
`,
);
const mf = new Miniflare({
  ...convertV4MiniflareOptions({
    modules: [
      { type: "ESModule", path: join(scratch, "entry.mjs") },
      ...readdirSync(join(root, "dist/ssr"), { recursive: true })
        .filter((name) => name.endsWith(".js"))
        .map((name) => ({ type: "ESModule", path: join(root, "dist/ssr", name) })),
    ],
    modulesRoot: root,
    compatibilityDate: "2026-02-24",
    compatibilityFlags: ["nodejs_compat"],
    d1Databases: { DB: "t02-primary", LAGGING_DB: "t02-lagging" },
    resourcePersistencePath: join(scratch, "d1"),
    // Clave NATIVA efímera y sintética de esta prueba; nunca se guarda ni se imprime.
    bindings: { BETTER_AUTH_SECRET: randomBytes(32).toString("hex") },
    log: new Log(LogLevel.ERROR),
    host: "127.0.0.1",
    port: 5182,
  }),
  cf: false,
  telemetry: { enabled: false },
  unsafeDevRegistryPath: join(scratch, "registry"),
});
const origin = "http://127.0.0.1:5182";
const credentials = { email: "regression@fixture.invalid", password: "Fixture-Regresion-2026!" };
const day = 24 * 60 * 60 * 1000;
let checks = 0;
let lastCookies = [];
const secrets = new Set();
function noSecrets(body) {
  if (!body || typeof body !== "object") return;
  for (const [key, value] of Object.entries(body)) {
    assert.ok(
      !/token|password|secret|hash/i.test(key) || key === "needsPasswordChange",
      "Campo sensible en JSON",
    );
    if (typeof value === "string")
      for (const secret of secrets) assert.ok(!value.includes(secret), "Token en JSON");
    noSecrets(value);
  }
}
class Browser {
  cookies = new Map();
  expectedVenueId;
  clone() {
    const copy = new Browser();
    copy.cookies = new Map(this.cookies);
    copy.expectedVenueId = this.expectedVenueId;
    return copy;
  }
  async call(path, { method = "GET", body, status = 200 } = {}) {
    const headers = {
      Cookie: [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
    };
    if (path.startsWith("/api/staff") && this.expectedVenueId)
      headers["X-Venue-Id"] = this.expectedVenueId;
    if (method === "POST") {
      headers.Origin = origin;
      headers["Content-Type"] = "application/json";
    }
    const response = await fetch(origin + path, {
      method,
      headers,
      ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
    });
    assert.equal(response.status, status, `${method} ${path}`);
    const data = await response.json();
    if (Object.hasOwn(data, "activeVenue")) this.expectedVenueId = data.activeVenue?.id;
    noSecrets(data);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.ok(Number(response.headers.get("x-t02-primary")) >= 1, "Auth nativa no abrió primario");
    assert.equal(
      Number(response.headers.get("x-t02-unconstrained")),
      0,
      "Auth nativa abrió una lectura replicable",
    );
    lastCookies = response.headers.getSetCookie();
    for (const cookie of lastCookies) {
      const first = cookie.split(";")[0];
      const index = first.indexOf("=");
      const name = first.slice(0, index);
      const value = first.slice(index + 1);
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
      if (name.includes("session_token") && value)
        secrets.add(decodeURIComponent(value).split(".")[0]);
    }
    noSecrets(data);
    checks++;
    return data;
  }
  login(password = credentials.password) {
    return this.call("/api/auth/sign-in/email", {
      method: "POST",
      body: { ...credentials, password },
    });
  }
}
try {
  const primary = await mf.getD1Database("DB");
  const replica = await mf.getD1Database("LAGGING_DB");
  const hash = await hashPassword(credentials.password);
  for (const database of [primary, replica]) {
    for (const file of readdirSync(join(root, "db/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .sort()) {
      for (const statement of readFileSync(join(root, "db/migrations", file), "utf8")
        .split("--> statement-breakpoint")
        .filter((sql) => sql.trim())) {
        await database.prepare(statement).run();
      }
    }
    const now = Date.now();
    await database
      .prepare(
        'INSERT INTO "user" (id,name,email,emailVerified,createdAt,updatedAt) VALUES (?,?,?,?,?,?)',
      )
      .bind("regression-user", "Persona sintética", credentials.email, 0, now, now)
      .run();
    await database
      .prepare(
        "INSERT INTO account (id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?)",
      )
      .bind(
        "regression-account",
        "regression-user",
        "credential",
        "regression-user",
        hash,
        now,
        now,
      )
      .run();
    await database
      .prepare("INSERT INTO venues (id,name) VALUES (?,?)")
      .bind("regression-venue", "Local sintético")
      .run();
    await database
      .prepare("INSERT INTO staff (user_id,venue_id,role,active) VALUES (?,?,?,?)")
      .bind("regression-user", "regression-venue", "admin", 1)
      .run();
  }
  async function freezeReplica() {
    await replica.prepare("DELETE FROM session").run();
    const { results } = await primary.prepare("SELECT * FROM session").all();
    for (const row of results) {
      const columns = Object.keys(row);
      await replica
        .prepare(
          `INSERT INTO session (${columns.map((column) => `"${column}"`).join(",")}) VALUES (${columns.map(() => "?").join(",")})`,
        )
        .bind(...Object.values(row))
        .run();
    }
  }
  const count = async (database) =>
    (await database.prepare("SELECT count(*) AS n FROM session").first()).n;
  async function ageSession() {
    await primary
      .prepare("UPDATE session SET expiresAt=?, updatedAt=? WHERE userId=?")
      .bind(Date.now() + 5 * day, Date.now() - 2 * day, "regression-user")
      .run();
    await freezeReplica();
  }
  const browser = new Browser();
  await browser.login();
  await freezeReplica();
  assert.equal((await browser.call("/api/venues/session")).user.id, "regression-user");
  const loggedOut = browser.clone();
  await ageSession();
  await browser.call("/api/auth/sign-out", { method: "POST", body: {} });
  assert.ok(
    lastCookies
      .filter((cookie) => cookie.split(";")[0].split("=")[0].includes("session_token"))
      .every((cookie) => cookie.includes("Max-Age=0")),
    "Logout reemitió una sesión vigente",
  );
  assert.equal(await count(primary), 0, "Logout no revocó en el primario");
  assert.equal(await count(replica), 1, "La réplica de prueba no conservó la sesión revocada");
  assert.equal((await loggedOut.call("/api/venues/session")).user, null);
  await loggedOut.call("/api/staff", { status: 401 });
  assert.equal(await loggedOut.call("/api/auth/get-session"), null);

  await browser.login();
  await ageSession();
  const beforeChange = browser.clone();
  await browser.call("/api/auth/change-password", {
    method: "POST",
    body: { currentPassword: credentials.password, newPassword: "Fixture-Regresion-Nueva-2026!" },
  });
  assert.equal(
    lastCookies.filter((cookie) => cookie.split(";")[0].split("=")[0].includes("session_token"))
      .length,
    1,
    "Void añadió otra cookie de sesión tras rotarla",
  );
  assert.ok(
    [...browser.cookies].some(
      ([name, value]) => name.includes("session_token") && value !== beforeChange.cookies.get(name),
    ),
    "No cambió la cookie de sesión",
  );
  assert.equal((await browser.call("/api/venues/session")).user.id, "regression-user");
  await browser.call("/api/staff");
  assert.equal((await beforeChange.call("/api/venues/session")).user, null);
  await beforeChange.call("/api/staff", { status: 401 });
  assert.equal(await beforeChange.call("/api/auth/get-session"), null);

  // Las lecturas normales todavía renuevan sesiones; la supresión es solo para mutaciones.
  await ageSession();
  const agedExpiry = (await primary.prepare("SELECT expiresAt FROM session").first()).expiresAt;
  assert.equal((await browser.call("/api/venues/session")).user.id, "regression-user");
  assert.ok(
    (await primary.prepare("SELECT expiresAt FROM session").first()).expiresAt > agedExpiry,
    "Se desactivó la renovación normal",
  );
  const renewed = browser.clone();
  await ageSession();
  await browser.call("/api/auth/sign-out", { method: "POST", body: {} });
  assert.equal((await renewed.call("/api/venues/session")).user, null);
  assert.equal(await count(primary), 0);
  assert.equal(await count(replica), 1);
  console.log(
    JSON.stringify(
      {
        httpChecks: checks,
        nativeAuthPrimary: true,
        staleReplicaDenied: true,
        agedPasswordRotation: true,
        agedLogout: true,
        normalRefresh: true,
        secretsInJson: false,
        runtime: "Worker compilado / middleware Void real",
      },
      null,
      2,
    ),
  );
} finally {
  await mf.dispose();
}
