import { hashPassword } from "better-auth/crypto";
import type { SeedContext } from "void/seed";
import { passwordChangeExpiry, passwordChangeIdentifier } from "../../shared/auth/policy";
import { DEVELOPMENT_VENUE_ID } from "./venues";

// Datos públicos de EJEMPLO, solo para la base local creada por `void db seed`.
// No usar este usuario ni esta contraseña en producción.
export const DEVELOPMENT_ADMIN = {
  id: "dev-user-admin",
  email: "admin@mesas.invalid",
  password: "Solo-Desarrollo-Mesas-2026!",
} as const;

export async function seedAuth({ db, schema }: SeedContext<typeof import("../schema")>) {
  const now = new Date();
  await db
    .insert(schema.userTable)
    .values({
      id: DEVELOPMENT_ADMIN.id,
      name: "Administrador de ejemplo (solo desarrollo)",
      email: DEVELOPMENT_ADMIN.email,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();
  const createdAccounts = await db
    .insert(schema.accountTable)
    .values({
      id: "dev-account-admin",
      accountId: DEVELOPMENT_ADMIN.id,
      providerId: "credential",
      userId: DEVELOPMENT_ADMIN.id,
      password: await hashPassword(DEVELOPMENT_ADMIN.password),
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .returning({ id: schema.accountTable.id });
  if (createdAccounts.length) {
    await db
      .insert(schema.verificationTable)
      .values({
        id: "dev-initial-password-admin",
        identifier: passwordChangeIdentifier(DEVELOPMENT_ADMIN.id),
        value: "required",
        expiresAt: passwordChangeExpiry,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
  }
  await db
    .insert(schema.staff)
    .values({
      userId: DEVELOPMENT_ADMIN.id,
      venueId: DEVELOPMENT_VENUE_ID,
      role: "admin",
    })
    .onConflictDoNothing();
}
