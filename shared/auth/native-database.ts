import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import type { VoidAuthConfigContext } from "void/auth";
import { userTable, sessionTable, accountTable, verificationTable } from "../../db/schema.ts";

// Contrato mínimo del binding utilizado aquí; no depende de tipos globales generados.
type SessionBinding = {
  withSession(constraint: "first-primary"): Parameters<typeof drizzle>[0];
};

const schema = {
  user: userTable,
  session: sessionTable,
  account: accountTable,
  verification: verificationTable,
};

// Configura el adapter de LA instancia nativa, antes de que Void consulte getSession.
// No basta revalidar staff: una réplica puede conservar un token ya revocado.
export function nativeDatabase({ defaults, env }: Pick<VoidAuthConfigContext, "defaults" | "env">) {
  const binding = env.DB as SessionBinding | undefined;
  // El generador de esquema no tiene bindings; conserva sus defaults de introspección.
  if (!binding) return defaults.database;
  const db = drizzle(binding.withSession("first-primary"), { schema });
  return drizzleAdapter(db, { provider: "sqlite", schema });
}
