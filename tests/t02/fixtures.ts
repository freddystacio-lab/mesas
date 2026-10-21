import { defineSeed } from "void/seed";
import { hashPassword } from "better-auth/crypto";
import { seedAuth } from "../../db/seed/auth";
import { seedVenues } from "../../db/seed/venues";

// Solo fixtures sintéticos en D1 local nuevo de este worktree.
export const fixturePassword = "Fixture-Personal-2026!";
export default defineSeed<typeof import("../../db/schema")>(async (context) => {
  if (context.dialect !== "sqlite") throw new Error("Solo D1 local de pruebas");
  await seedVenues(context);
  await seedAuth(context);
  const { db, schema } = context;
  await db.insert(schema.venues).values([
    { id: "fixture-A", name: "Local A sintético" },
    { id: "fixture-B", name: "Local B sintético" },
    { id: "fixture-C", name: "Local C ajeno" },
  ]);
  for (const id of ["admin", "admin2", "multi", "caja", "outside"]) {
    const now = new Date();
    const userId = `fixture-${id}`;
    await db.insert(schema.userTable).values({
      id: userId,
      name: `Persona sintética ${id}`,
      email: `${id}@fixture.invalid`,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(schema.accountTable).values({
      id: `account-${userId}`,
      accountId: userId,
      providerId: "credential",
      userId,
      password: await hashPassword(fixturePassword),
      createdAt: now,
      updatedAt: now,
    });
  }
  await db.insert(schema.staff).values([
    { userId: "fixture-admin", venueId: "fixture-A", role: "admin" },
    { userId: "fixture-admin", venueId: "fixture-B", role: "caja" },
    { userId: "fixture-admin2", venueId: "fixture-A", role: "admin" },
    { userId: "fixture-multi", venueId: "fixture-A", role: "mesero" },
    { userId: "fixture-multi", venueId: "fixture-B", role: "admin" },
    { userId: "fixture-caja", venueId: "fixture-A", role: "caja" },
    { userId: "fixture-outside", venueId: "fixture-C", role: "admin" },
  ]);
});
