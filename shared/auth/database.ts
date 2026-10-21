import { drizzle } from "drizzle-orm/d1";
import type { CloudContext } from "void";
import * as schema from "../../db/schema";

// Las decisiones de permisos deben ver revocaciones de otras peticiones inmediatamente.
// void/db empieza first-unconstrained; auth/personal empiezan explícitamente en el primario.
export function authDatabase(c: CloudContext) {
  return drizzle(
    c.env.DB.withSession("first-primary") as unknown as Parameters<typeof drizzle>[0],
    { schema },
  );
}
