import type { CloudContext } from "void";
import { and, eq, sql } from "void/db";
import * as v from "valibot";
import { staff, userTable, accountTable, verificationTable } from "../../db/schema";
import { can, requireVenue } from "../rbac";
import { expectedStaffVenueSchema } from "../validation/staff";
import { authDatabase } from "./database";
import { nativeAuth } from "./native";
import { fail } from "./http";
import { passwordChangeExpiry, passwordChangeIdentifier } from "./policy";
import type { CreateStaffInput, PublicStaff, UpdateStaffInput, VenueContext } from "./contracts";

const publicColumns = {
  userId: staff.userId,
  name: userTable.name,
  email: userTable.email,
  role: staff.role,
  active: staff.active,
};
// Verifica primero identidad, pertenencia y cookie firmada; el ID cliente solo compara.
// También se usa desde SSR, con el local obtenido por el loader en el servidor.
export async function requireStaffContext(c: CloudContext, expectedVenueId: unknown) {
  const context = await requireVenue(c);
  const expected = v.safeParse(expectedStaffVenueSchema, expectedVenueId);
  if (!expected.success) fail(400, "INVALID_INPUT", "Falta un local esperado válido.");
  if (expected.output !== context.venue.id)
    fail(409, "VENUE_CONTEXT_CHANGED", "El local cambió. Confirma el contexto antes de continuar.");
  if (!can(context, "staff:manage"))
    fail(403, "FORBIDDEN", "No tienes permiso para realizar esta acción.");
  return context;
}
// Este predicado se evalúa dentro de cada escritura: una revocación concurrente no permite altas.
function actorIsAdmin(context: VenueContext) {
  return sql`exists (select 1 from staff as actor where actor.user_id = ${context.user.id} and actor.venue_id = ${context.venue.id} and actor.active = 1 and actor.role = 'admin')`;
}
export async function listStaff(c: CloudContext, expectedVenueId: unknown): Promise<PublicStaff[]> {
  const context = await requireStaffContext(c, expectedVenueId);
  return authDatabase(c)
    .select(publicColumns)
    .from(staff)
    .innerJoin(userTable, eq(userTable.id, staff.userId))
    .where(and(eq(staff.venueId, context.venue.id), actorIsAdmin(context)))
    .orderBy(userTable.name, userTable.id);
}
export async function createStaff(
  c: CloudContext,
  body: CreateStaffInput,
  expectedVenueId: unknown,
): Promise<PublicStaff> {
  const context = await requireStaffContext(c, expectedVenueId);
  const db = authDatabase(c);
  const [existing] = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.email, body.email))
    .limit(1);
  let createdUserId = existing?.id ?? "";
  if (body.mode === "link") {
    if (!existing) fail(404, "NOT_FOUND", "No hay una cuenta para vincular con ese email.");
    const rows = await db
      .insert(staff)
      .select(
        db
          .select({
            userId: userTable.id,
            venueId: sql<string>`${context.venue.id}`.as("venueId"),
            role: sql<CreateStaffInput["role"]>`${body.role}`.as("role"),
            active: sql<boolean>`1`.as("active"),
          })
          .from(userTable)
          .where(and(eq(userTable.id, existing.id), actorIsAdmin(context))),
      )
      .onConflictDoNothing()
      .returning({ userId: staff.userId });
    if (!rows.length) {
      await requireStaffContext(c, expectedVenueId);
      fail(
        409,
        "STAFF_CONFLICT",
        "La cuenta ya está vinculada a este local; edita su pertenencia.",
      );
    }
  } else {
    if (existing) fail(409, "STAFF_CONFLICT", "La cuenta ya existe; usa la opción de vincular.");
    const id = crypto.randomUUID();
    const now = new Date();
    const hash = await (await nativeAuth(c).$context).password.hash(body.password);
    // Batch D1 atómico. Si otro alta gana el email, no crea credencial, marcador ni staff ajenos.
    const newUser = db
      .select({
        id: sql<string>`${id}`.as("id"),
        name: sql<string>`${body.name}`.as("name"),
        email: sql<string>`${body.email}`.as("email"),
        emailVerified: sql<boolean>`0`.as("emailVerified"),
        image: sql<string | null>`null`.as("image"),
        createdAt: sql<Date>`${now.getTime()}`.as("createdAt"),
        updatedAt: sql<Date>`${now.getTime()}`.as("updatedAt"),
      })
      .from(staff)
      .where(
        and(
          eq(staff.userId, context.user.id),
          eq(staff.venueId, context.venue.id),
          eq(staff.role, "admin"),
          eq(staff.active, true),
        ),
      );
    const ownsNewUser = and(eq(userTable.id, id), actorIsAdmin(context));
    const result = await db.batch([
      db.insert(userTable).select(newUser).onConflictDoNothing().returning({ id: userTable.id }),
      db.insert(accountTable).select(
        db
          .select({
            id: sql<string>`${crypto.randomUUID()}`.as("id"),
            accountId: userTable.id,
            providerId: sql<string>`'credential'`.as("providerId"),
            userId: userTable.id,
            accessToken: sql<string | null>`null`.as("accessToken"),
            refreshToken: sql<string | null>`null`.as("refreshToken"),
            idToken: sql<string | null>`null`.as("idToken"),
            accessTokenExpiresAt: sql<Date | null>`null`.as("accessTokenExpiresAt"),
            refreshTokenExpiresAt: sql<Date | null>`null`.as("refreshTokenExpiresAt"),
            scope: sql<string | null>`null`.as("scope"),
            password: sql<string>`${hash}`.as("password"),
            createdAt: sql<Date>`${now.getTime()}`.as("createdAt"),
            updatedAt: sql<Date>`${now.getTime()}`.as("updatedAt"),
          })
          .from(userTable)
          .where(ownsNewUser),
      ),
      db.insert(verificationTable).select(
        db
          .select({
            id: sql<string>`${crypto.randomUUID()}`.as("id"),
            identifier: sql<string>`${passwordChangeIdentifier(id)}`.as("identifier"),
            value: sql<string>`'required'`.as("value"),
            expiresAt: sql<Date>`${passwordChangeExpiry.getTime()}`.as("expiresAt"),
            createdAt: sql<Date>`${now.getTime()}`.as("createdAt"),
            updatedAt: sql<Date>`${now.getTime()}`.as("updatedAt"),
          })
          .from(userTable)
          .where(ownsNewUser),
      ),
      db.insert(staff).select(
        db
          .select({
            userId: userTable.id,
            venueId: sql<string>`${context.venue.id}`.as("venueId"),
            role: sql<CreateStaffInput["role"]>`${body.role}`.as("role"),
            active: sql<boolean>`1`.as("active"),
          })
          .from(userTable)
          .where(ownsNewUser),
      ),
    ]);
    if (!result[0].length) {
      await requireStaffContext(c, expectedVenueId);
      fail(409, "STAFF_CONFLICT", "No se pudo crear la cuenta; actualiza el listado.");
    }
    createdUserId = id;
  }
  const userId = createdUserId;
  const [created] = await db
    .select(publicColumns)
    .from(staff)
    .innerJoin(userTable, eq(userTable.id, staff.userId))
    .where(and(eq(staff.venueId, context.venue.id), eq(staff.userId, userId)));
  return created;
}
export async function updateStaff(
  c: CloudContext,
  userId: string,
  body: UpdateStaffInput,
  expectedVenueId: unknown,
): Promise<PublicStaff> {
  const context = await requireStaffContext(c, expectedVenueId);
  const db = authDatabase(c);
  // Un único UPDATE evalúa la protección del último admin en SQLite, también bajo concurrencia.
  const keepsAdministrator = sql`(${staff.role} <> 'admin' or ${staff.active} = 0 or
    (coalesce(${body.role ?? null}, ${staff.role}) = 'admin' and coalesce(${body.active === undefined ? null : Number(body.active)}, ${staff.active}) = 1) or
    exists (select 1 from staff as other where other.venue_id = ${context.venue.id} and other.user_id <> ${userId} and other.role = 'admin' and other.active = 1))`;
  const [updated] = await db
    .update(staff)
    .set(body)
    .where(
      and(
        eq(staff.venueId, context.venue.id),
        eq(staff.userId, userId),
        actorIsAdmin(context),
        keepsAdministrator,
      ),
    )
    .returning({ userId: staff.userId });
  if (!updated) {
    await requireStaffContext(c, expectedVenueId);
    const [target] = await db
      .select({ userId: staff.userId })
      .from(staff)
      .where(and(eq(staff.venueId, context.venue.id), eq(staff.userId, userId)));
    if (!target) fail(404, "NOT_FOUND", "No hay personal con ese identificador en este local.");
    fail(409, "LAST_ADMIN", "El local debe conservar al menos un administrador activo.");
  }
  const [result] = await db
    .select(publicColumns)
    .from(staff)
    .innerJoin(userTable, eq(userTable.id, staff.userId))
    .where(and(eq(staff.venueId, context.venue.id), eq(staff.userId, userId)));
  return result;
}
