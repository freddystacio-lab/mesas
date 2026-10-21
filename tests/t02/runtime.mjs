import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

// Runtime de Workers iniciado con vp dev, y fixtures.ts sembrado SOLO en este worktree.
const origin = "http://127.0.0.1:5182";
const password = "Fixture-Personal-2026!";
const directory = new URL("../../.void/v3/d1/miniflare-D1DatabaseObject/", import.meta.url);
const files = readdirSync(directory).filter((file) => {
  if (!file.endsWith(".sqlite")) return false;
  const candidate = new Database(fileURLToPath(new URL(file, directory)), { readonly: true });
  try {
    return !!candidate
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='staff'")
      .get();
  } finally {
    candidate.close();
  }
});
assert.equal(files.length, 1, "Solo debe existir el D1 local del worktree");
const sqlite = new Database(fileURLToPath(new URL(files[0], directory)), { fileMustExist: true });
let checks = 0;
const secrets = new Set();
function noSecrets(body) {
  if (body && typeof body === "object") {
    for (const [key, value] of Object.entries(body)) {
      assert.ok(
        !/token|password|secret|hash/i.test(key) || ["needsPasswordChange"].includes(key),
        "Campo sensible en JSON",
      );
      noSecrets(value);
    }
  }
  if (typeof body === "string")
    for (const secret of secrets) assert.ok(!body.includes(secret), "Valor sensible en JSON");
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
  async call(
    path,
    { method = "GET", body, expected = 200, source = origin, raw, headers: supplied = {} } = {},
  ) {
    const headers = { ...supplied };
    if (path.startsWith("/api/staff") && this.expectedVenueId)
      headers["X-Venue-Id"] ??= this.expectedVenueId;
    if (this.cookies.size)
      headers.Cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    if (method !== "GET") {
      if (source !== null) headers.Origin = source;
      headers["Content-Type"] ??= "application/json";
    }
    const response = await fetch(origin + path, {
      method,
      headers,
      ...(method === "GET"
        ? {}
        : { body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }),
      redirect: "manual",
    });
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      assert.fail(`JSON esperado en ${method} ${path}: HTTP ${response.status}`);
    }
    noSecrets(data);
    if (Object.hasOwn(data, "activeVenue")) this.expectedVenueId = data.activeVenue?.id;
    assert.ok(
      (Array.isArray(expected) ? expected : [expected]).includes(response.status),
      `${method} ${path}: estado inesperado (${JSON.stringify(data)})`,
    );
    assert.ok(
      response.headers.get("cache-control")?.includes("no-store"),
      `${path}: falta no-store`,
    );
    for (const cookie of response.headers.getSetCookie()) {
      const first = cookie.split(";")[0];
      const position = first.indexOf("=");
      const name = first.slice(0, position);
      const value = first.slice(position + 1);
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
      if (name.includes("session_token") && value) {
        assert.match(cookie, /HttpOnly/i);
        assert.match(cookie, /SameSite=Lax/i);
        secrets.add(decodeURIComponent(value).split(".")[0]);
      }
      if (name === "mesas.venue" && value) {
        assert.match(cookie, /HttpOnly/i);
        assert.match(cookie, /SameSite=Lax/i);
        assert.match(cookie, /Path=\//i);
        assert.ok(!cookie.includes("fixture-admin"), "Cookie de local expone identidad");
      }
    }
    noSecrets(data);
    checks++;
    return data;
  }
  login(email, pass = password) {
    return this.call("/api/auth/sign-in/email", {
      method: "POST",
      body: { email, password: pass },
    });
  }
  select(venueId) {
    return this.call("/api/venues/active", { method: "POST", body: { venueId } });
  }
  context() {
    return this.call("/api/venues/session");
  }
}
try {
  const anonymous = new Browser();
  assert.equal((await anonymous.context()).user, null);
  for (const path of ["/api/venues", "/api/staff"]) await anonymous.call(path, { expected: 401 });
  await anonymous.call("/api/venues/active", {
    method: "POST",
    body: { venueId: "fixture-A" },
    expected: 401,
  });
  await anonymous.call("/api/staff", { method: "POST", body: {}, expected: 401 });
  await anonymous.call("/api/staff/fixture-admin", {
    method: "PATCH",
    body: { role: "admin" },
    expected: 401,
  });
  await anonymous.call("/api/auth/change-password", {
    method: "POST",
    body: { currentPassword: password, newPassword: "Fixture-Nueva-2026!" },
    expected: 401,
  });
  const wrong = await anonymous.call("/api/auth/sign-in/email", {
    method: "POST",
    body: { email: "admin@fixture.invalid", password: "incorrecta" },
    expected: 401,
  });
  const absent = await anonymous.call("/api/auth/sign-in/email", {
    method: "POST",
    body: { email: "absent@fixture.invalid", password: "incorrecta" },
    expected: 401,
  });
  assert.deepEqual(wrong, absent, "Login permite enumerar cuentas");
  await anonymous.call("/api/auth/sign-in/email", {
    method: "POST",
    body: { email: "invalid", password },
    expected: 400,
  });
  await anonymous.call("/api/auth/sign-in/email", {
    method: "POST",
    body: { email: "admin@fixture.invalid", password, callbackURL: "https://evil.invalid" },
    expected: 400,
  });
  for (const source of [null, "null", "https://evil.invalid", "http://localhost:5182"]) {
    await anonymous.call("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: "admin@fixture.invalid", password },
      source,
      expected: 403,
    });
  }
  for (const [method, path] of [
    ["POST", "/api/auth/sign-up/email"],
    ["GET", "/api/auth/list-sessions"],
    ["GET", "/api/auth/list-accounts"],
    ["POST", "/api/auth/request-password-reset"],
    ["POST", "/api/auth/reset-password"],
    ["POST", "/api/auth/update-user"],
    ["POST", "/api/auth/change-email"],
    ["POST", "/api/auth/get-session"],
    ["POST", "/api/auth/sign-in/social"],
  ]) {
    await anonymous.call(path, { method, body: method === "POST" ? {} : undefined, expected: 404 });
  }
  assert.equal(await anonymous.call("/api/auth/get-session"), null);

  const admin = new Browser();
  const login = await admin.login("admin@fixture.invalid");
  assert.deepEqual(Object.keys(login), ["user"]);
  assert.deepEqual(Object.keys(login.user).sort(), ["email", "id", "name"]);
  assert.equal((await admin.context()).needsVenueSelection, true);
  assert.equal((await admin.select("fixture-A")).activeVenue.role, "admin");
  assert.equal((await admin.context()).activeVenue.id, "fixture-A");
  const native = await admin.call("/api/auth/get-session?disableCookieCache=true");
  assert.deepEqual(Object.keys(native), ["user"]);
  const staffA = await admin.call("/api/staff");
  assert.ok(staffA.some((entry) => entry.userId === "fixture-multi"));
  assert.ok(!staffA.some((entry) => entry.userId === "fixture-outside"));
  assert.deepEqual(Object.keys(staffA[0]).sort(), ["active", "email", "name", "role", "userId"]);
  assert.deepEqual((await admin.call("/api/venues")).map((venue) => venue.id).sort(), [
    "fixture-A",
    "fixture-B",
  ]);
  await admin.call("/api/venues/active", {
    method: "POST",
    body: { venueId: "fixture-C" },
    expected: 403,
  });
  await admin.call("/api/venues/active", {
    method: "POST",
    body: { venueId: "../bad" },
    expected: 400,
  });
  await admin.call("/api/venues/active", { method: "POST", raw: "{", expected: 400 });
  for (const source of [null, "null", "https://evil.invalid", "http://localhost:5182"]) {
    await admin.call("/api/venues/active", {
      method: "POST",
      body: { venueId: "fixture-A" },
      source,
      expected: 403,
    });
    await admin.call("/api/staff", { method: "POST", body: {}, source, expected: 403 });
    await admin.call("/api/staff/fixture-admin2", {
      method: "PATCH",
      body: { active: false },
      source,
      expected: 403,
    });
    await admin.call("/api/auth/sign-out", { method: "POST", body: {}, source, expected: 403 });
    await admin.call("/api/auth/change-password", {
      method: "POST",
      body: { currentPassword: password, newPassword: "Fixture-Nueva-2026!" },
      source,
      expected: 403,
    });
  }
  const tampered = admin.clone();
  tampered.cookies.set("mesas.venue", "fixture-C.firma-inventada");
  assert.equal((await tampered.context()).activeVenue, null);
  await tampered.call("/api/staff", { expected: 403 });
  const anotherSession = new Browser();
  await anotherSession.login("admin@fixture.invalid");
  anotherSession.cookies.set("mesas.venue", admin.cookies.get("mesas.venue"));
  assert.equal(
    (await anotherSession.context()).activeVenue,
    null,
    "Aceptó cookie de otra sesión del mismo usuario",
  );
  await anotherSession.call("/api/staff", { expected: 403 });
  const multi = new Browser();
  await multi.login("multi@fixture.invalid");
  multi.cookies.set("mesas.venue", admin.cookies.get("mesas.venue"));
  assert.equal((await multi.context()).activeVenue, null, "Aceptó cookie de otro usuario");
  assert.equal((await multi.select("fixture-A")).activeVenue.role, "mesero");
  await multi.call("/api/staff", { expected: 403 });
  await multi.call("/api/staff", {
    method: "POST",
    body: { mode: "link", email: "outside@fixture.invalid", role: "admin" },
    expected: 403,
  });
  await multi.call("/api/staff/fixture-multi", {
    method: "PATCH",
    body: { role: "admin" },
    expected: 403,
  });
  assert.equal((await multi.select("fixture-B")).activeVenue.role, "admin");
  assert.equal((await multi.call("/api/staff")).length, 2);
  assert.equal((await admin.select("fixture-B")).activeVenue.role, "caja");
  await admin.call("/api/staff", { expected: 403 });
  await admin.select("fixture-A");
  const caja = new Browser();
  await caja.login("caja@fixture.invalid");
  assert.equal((await caja.context()).activeVenue.role, "caja", "No seleccionó local único");
  await caja.call("/api/staff", { expected: 403 });

  await admin.call("/api/staff/fixture-multi", { method: "PATCH", body: { role: "caja" } });
  await multi.select("fixture-A");
  assert.equal((await multi.context()).activeVenue.role, "caja");
  assert.ok((await multi.context()).permissions.includes("payments:write"));
  await admin.call("/api/staff/fixture-multi", { method: "PATCH", body: { role: "mesero" } });
  assert.ok(!(await multi.context()).permissions.includes("payments:write"));
  await admin.call("/api/staff/fixture-multi", { method: "PATCH", body: { active: false } });
  assert.equal((await multi.context()).activeVenue, null);
  assert.deepEqual(
    (await multi.call("/api/venues")).map((venue) => venue.id),
    ["fixture-B"],
  );
  await multi.call("/api/venues/active", {
    method: "POST",
    body: { venueId: "fixture-A" },
    expected: 403,
  });
  await multi.call("/api/staff", { expected: 403 });
  assert.equal((await multi.select("fixture-B")).activeVenue.role, "admin");
  await multi.call("/api/staff");
  await admin.call("/api/staff/fixture-multi", { method: "PATCH", body: { active: true } });
  await admin.call("/api/staff/fixture-outside", {
    method: "PATCH",
    body: { role: "mesero" },
    expected: 404,
  });
  await admin.call("/api/staff/no-existe", {
    method: "PATCH",
    body: { active: false },
    expected: 404,
  });
  for (const body of [
    {},
    { role: "owner" },
    { active: "false" },
    { venueId: "fixture-C", role: "admin" },
    { userId: "fixture-admin", active: false },
  ]) {
    await admin.call("/api/staff/fixture-admin2", { method: "PATCH", body, expected: 400 });
  }

  const before = sqlite
    .prepare(
      'SELECT u.name, u.email, a.password FROM "user" u JOIN account a ON a.userId=u.id WHERE u.id=?',
    )
    .get("fixture-outside");
  const outsideStaff = sqlite
    .prepare("SELECT * FROM staff WHERE user_id=? AND venue_id=?")
    .get("fixture-outside", "fixture-C");
  await admin.call("/api/staff", {
    method: "POST",
    body: {
      mode: "create",
      name: "Intento",
      email: "outside@fixture.invalid",
      password: "Fixture-Intento-2026!",
      role: "admin",
    },
    expected: 409,
  });
  await admin.call("/api/staff", {
    method: "POST",
    body: { mode: "link", email: "outside@fixture.invalid", password, role: "mesero" },
    expected: 400,
  });
  const linked = await admin.call("/api/staff", {
    method: "POST",
    body: { mode: "link", email: "outside@fixture.invalid", role: "mesero" },
    expected: 201,
  });
  assert.equal(linked.name, before.name);
  assert.ok(
    JSON.stringify(
      sqlite
        .prepare(
          'SELECT u.name, u.email, a.password FROM "user" u JOIN account a ON a.userId=u.id WHERE u.id=?',
        )
        .get("fixture-outside"),
    ) === JSON.stringify(before),
    "Vincular cambió credenciales o perfil",
  );
  assert.deepEqual(
    sqlite
      .prepare("SELECT * FROM staff WHERE user_id=? AND venue_id=?")
      .get("fixture-outside", "fixture-C"),
    outsideStaff,
  );
  await admin.call("/api/staff", {
    method: "POST",
    body: { mode: "link", email: "outside@fixture.invalid", role: "admin" },
    expected: 409,
  });
  await admin.call("/api/staff", {
    method: "POST",
    body: { mode: "link", email: "absent@fixture.invalid", role: "mesero" },
    expected: 404,
  });
  for (const body of [
    {},
    {
      mode: "create",
      name: "Nuevo",
      email: "new@fixture.invalid",
      password: "short",
      role: "mesero",
    },
    { mode: "link", email: "outside@fixture.invalid", role: "mesero", venueId: "fixture-C" },
  ])
    await admin.call("/api/staff", { method: "POST", body, expected: 400 });
  const fresh = await admin.call("/api/staff", {
    method: "POST",
    body: {
      mode: "create",
      name: "Alta sintética",
      email: "fresh@fixture.invalid",
      password,
      role: "caja",
    },
    expected: 201,
  });
  assert.equal(fresh.active, true);
  const newBrowser = new Browser();
  await newBrowser.login("fresh@fixture.invalid");
  assert.equal((await newBrowser.context()).needsPasswordChange, true);
  assert.deepEqual((await newBrowser.context()).permissions, []);
  await newBrowser.call("/api/staff", { expected: 403 });
  const oldSession = newBrowser.clone();
  await newBrowser.call("/api/auth/change-password", {
    method: "POST",
    body: { currentPassword: "incorrecta", newPassword: "Fixture-Changed-2026!" },
    expected: 400,
  });
  assert.equal((await newBrowser.context()).needsPasswordChange, true);
  await newBrowser.call("/api/auth/change-password", {
    method: "POST",
    body: { currentPassword: password, newPassword: password },
    expected: 400,
  });
  await newBrowser.call("/api/auth/change-password", {
    method: "POST",
    body: {
      currentPassword: password,
      newPassword: "Fixture-Changed-2026!",
      revokeOtherSessions: false,
    },
    expected: 400,
  });
  // Regresión P2: sesión vigente que ya requiere la renovación diaria nativa.
  const day = 24 * 60 * 60 * 1000;
  sqlite
    .prepare("UPDATE session SET expiresAt=?, updatedAt=? WHERE userId=?")
    .run(Date.now() + 5 * day, Date.now() - 2 * day, fresh.userId);
  await newBrowser.call("/api/auth/change-password", {
    method: "POST",
    body: { currentPassword: password, newPassword: "Fixture-Changed-2026!" },
  });
  assert.equal(
    (await newBrowser.context()).user?.id,
    fresh.userId,
    "La renovación de Void sobrescribió la nueva cookie tras cambiar contraseña",
  );
  assert.equal((await newBrowser.context()).needsPasswordChange, false);
  assert.equal((await newBrowser.context()).activeVenue.role, "caja");
  assert.equal((await oldSession.context()).user, null, "Cambio no revocó sesión anterior");
  const retry = new Browser();
  await retry.call("/api/auth/sign-in/email", {
    method: "POST",
    body: { email: "fresh@fixture.invalid", password },
    expected: 401,
  });
  await retry.login("fresh@fixture.invalid", "Fixture-Changed-2026!");

  const initial = new Browser();
  await initial.login("admin@mesas.invalid", "Solo-Desarrollo-Mesas-2026!");
  assert.equal((await initial.context()).needsPasswordChange, true);
  await initial.call("/api/staff", { expected: 403 });
  await initial.call("/api/auth/change-password", {
    method: "POST",
    body: {
      currentPassword: "Solo-Desarrollo-Mesas-2026!",
      newPassword: "Fixture-Admin-Cambiada-2026!",
    },
  });
  assert.equal((await initial.context()).needsPasswordChange, false);
  await initial.call("/api/staff");
  await initial.call("/api/staff/dev-user-admin", {
    method: "PATCH",
    body: { active: false },
    expected: 409,
  });
  await initial.call("/api/staff/dev-user-admin", {
    method: "PATCH",
    body: { role: "caja" },
    expected: 409,
  });

  const admin2 = new Browser();
  await admin2.login("admin2@fixture.invalid");
  await admin2.context();
  // Dos peticiones simultáneas intentan quitar los dos últimos admin del mismo local.
  const outcomes = await Promise.all([
    admin.call("/api/staff/fixture-admin", {
      method: "PATCH",
      body: { role: "mesero" },
      expected: [200, 409],
    }),
    admin2.call("/api/staff/fixture-admin2", {
      method: "PATCH",
      body: { active: false },
      expected: [200, 409],
    }),
  ]);
  assert.equal(outcomes.filter((outcome) => outcome.error?.code === "LAST_ADMIN").length, 1);
  assert.equal(
    sqlite
      .prepare(
        "SELECT count(*) AS n FROM staff WHERE venue_id='fixture-A' AND active=1 AND role='admin'",
      )
      .get().n,
    1,
  );
  const survivor = outcomes[0].error ? admin : admin2;
  const removed = outcomes[0].error ? admin2 : admin;
  await removed.call("/api/staff", { expected: 403 });
  await survivor.call("/api/staff");
  const beforeLogout = admin2.clone();
  sqlite
    .prepare("UPDATE session SET expiresAt=?, updatedAt=? WHERE userId=?")
    .run(Date.now() + 5 * day, Date.now() - 2 * day, "fixture-admin2");
  await admin2.call("/api/auth/sign-out", { method: "POST", body: {} });
  assert.equal((await beforeLogout.context()).user, null, "Logout no revocó la sesión envejecida");
  assert.equal((await admin2.context()).user, null);
  await admin2.call("/api/staff", { expected: 401 });

  const expired = new Browser();
  await expired.login("caja@fixture.invalid");
  sqlite
    .prepare("UPDATE session SET expiresAt=? WHERE userId=?")
    .run(Date.now() - 1000, "fixture-caja");
  await expired.call("/api/venues", { expected: 401 });
  const brokenSession = admin.clone();
  for (const name of brokenSession.cookies.keys())
    if (name.includes("session_token")) brokenSession.cookies.set(name, "firma-inventada");
  await brokenSession.call("/api/venues", { expected: 401 });
  assert.deepEqual(sqlite.pragma("foreign_key_check"), []);
  assert.deepEqual(sqlite.pragma("integrity_check"), [{ integrity_check: "ok" }]);
  console.log(
    JSON.stringify(
      {
        httpChecks: checks,
        runtime: "Void / Workers real",
        database: "D1 nuevo de este worktree",
        secretsInJson: false,
        foreignKeys: "ok",
        integrity: "ok",
      },
      null,
      2,
    ),
  );
} finally {
  sqlite.close();
}
