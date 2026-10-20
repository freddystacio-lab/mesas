import type { SeedContext } from "void/seed";

export const DEVELOPMENT_VENUE_ID = "dev-venue-sucursal";

export async function seedVenues({ db, schema }: SeedContext<typeof import("../schema")>) {
  await db
    .insert(schema.venues)
    .values({ id: DEVELOPMENT_VENUE_ID, name: "Sucursal" })
    .onConflictDoNothing();
}
