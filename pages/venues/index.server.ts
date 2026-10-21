import { defineHandler, type InferProps } from "void";
import { sessionContext } from "../../shared/auth/session";
export type Props = InferProps<typeof loader>;
export const loader = defineHandler(async (c) => {
  const context = await sessionContext(c);
  if (!context.user) return c.redirect("/login");
  if (context.needsPasswordChange) return c.redirect("/login");
  return { context };
});
