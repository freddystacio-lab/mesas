import { describe, expect, it } from "vitest";
import * as v from "valibot";
import { can, internalDestination, meetsRole, rolePermissions } from "./policy";
import { permissions, roles, type SessionContext, type VenueContext } from "./contracts";
import { createStaffSchema, updateStaffSchema } from "../validation/staff";
import { changePasswordSchema, loginSchema } from "../validation/auth";
import { activeVenueSchema } from "../validation/venues";
import { sameOrigin } from "./http";

const user = { id: "synthetic", name: "Ejemplo", email: "synthetic@mesas.invalid" };
describe("matriz de permisos del plan", () => {
  for (const role of roles) {
    it(`evalúa todas las capacidades de ${role}`, () => {
      const context: VenueContext = { user, venue: { id: "A", name: "A" }, role };
      for (const permission of permissions) {
        const expected =
          ["tables:read", "orders:write", "orders:request-bill"].includes(permission) ||
          role === "admin" ||
          (role === "caja" &&
            ["splits:write", "payments:write", "orders:close", "reports:read"].includes(
              permission,
            ));
        expect(can(context, permission)).toBe(expected);
      }
      expect(meetsRole(role, "caja")).toBe(role !== "mesero");
      expect(meetsRole(role, "admin")).toBe(role === "admin");
    });
  }
  it("el contexto público bloquea permisos durante el cambio inicial y sin local", () => {
    const context: SessionContext = {
      user,
      venues: [],
      activeVenue: { id: "A", name: "A", role: "admin" },
      permissions: [...rolePermissions.admin],
      needsPasswordChange: true,
      needsVenueSelection: false,
    };
    expect(can(context, "staff:manage")).toBe(false);
    expect(can({ ...context, needsPasswordChange: false, activeVenue: null }, "staff:manage")).toBe(
      false,
    );
    expect(can({ ...context, needsPasswordChange: false }, "staff:manage")).toBe(true);
  });
});
describe("contratos de entrada y CSRF", () => {
  const password = "Ejemplo-Sintetico-2026!";
  it("normaliza email y rechaza campos de escalada, IDs y contraseñas al vincular", () => {
    expect(v.parse(loginSchema, { email: "  TEST@mesas.invalid ", password }).email).toBe(
      "test@mesas.invalid",
    );
    expect(
      v.safeParse(createStaffSchema, { mode: "link", email: user.email, role: "admin", password })
        .success,
    ).toBe(false);
    expect(
      v.safeParse(createStaffSchema, {
        mode: "create",
        email: user.email,
        role: "owner",
        password,
        name: "Ejemplo",
      }).success,
    ).toBe(false);
    expect(
      v.safeParse(createStaffSchema, {
        mode: "create",
        email: user.email,
        role: "admin",
        password,
        name: "Ejemplo",
        venueId: "B",
      }).success,
    ).toBe(false);
    expect(v.safeParse(updateStaffSchema, {}).success).toBe(false);
    expect(v.safeParse(updateStaffSchema, { active: "false" }).success).toBe(false);
    expect(v.safeParse(updateStaffSchema, { role: "caja", userId: "otro" }).success).toBe(false);
    expect(v.safeParse(activeVenueSchema, { venueId: "../A" }).success).toBe(false);
    expect(
      v.safeParse(changePasswordSchema, { currentPassword: password, newPassword: password })
        .success,
    ).toBe(false);
    expect(
      v.safeParse(changePasswordSchema, { currentPassword: password, newPassword: "short" })
        .success,
    ).toBe(false);
  });
  it("exige Origin exacto aun para otros subdominios del mismo sitio", () => {
    const request = (origin?: string, site?: string) =>
      new Request("https://mesas.invalid/api/staff", {
        method: "POST",
        headers: { ...(origin ? { origin } : {}), ...(site ? { "sec-fetch-site": site } : {}) },
      });
    expect(sameOrigin(request("https://mesas.invalid", "same-origin"))).toBe(true);
    for (const origin of [
      undefined,
      "null",
      "https://otro.mesas.invalid",
      "http://mesas.invalid",
      "https://mesas.invalid:5182",
    ])
      expect(sameOrigin(request(origin))).toBe(false);
    expect(sameOrigin(request("https://mesas.invalid", "same-site"))).toBe(false);
  });
  it("restringe redirecciones a landings de T02", () => {
    for (const destination of [
      "//evil.invalid",
      "https://evil.invalid",
      "/tables",
      "/\\evil.invalid",
      "%2f%2fevil.invalid",
      undefined,
    ])
      expect(internalDestination(destination)).toBe("/venues");
    expect(internalDestination("/admin/staff")).toBe("/admin/staff");
  });
});
