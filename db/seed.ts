import { defineSeed } from "void/seed";
import { eq } from "void/db";
import { seedVenues } from "./seed/venues";
import { seedAuth } from "./seed/auth";
import { seedMenu } from "./seed/menu";

// void db seed reinicia SOLO el D1 local antes de llamar este runner.
// Los módulos también pueden repetirse sin duplicar filas ni reactivar usuarios.
export default defineSeed<typeof import("./schema")>(async (context) => {
  if (context.dialect !== "sqlite") throw new Error("Este seed de ejemplo solo admite D1 local.");
  const { db, schema } = context;
  const [message] = await db
    .select()
    .from(schema.messages)
    .where(eq(schema.messages.text, "Hello from Void"))
    .limit(1);
  if (!message) await db.insert(schema.messages).values({ text: "Hello from Void" });
  await seedVenues(context);
  await seedAuth(context);
  await seedMenu(context);
});
