import { defineHandler, type InferProps } from "void";
import { sessionContext } from "../../shared/auth/session";
import { internalDestination } from "../../shared/auth/policy";
export type Props = InferProps<typeof loader>;
export const loader = defineHandler(async (c) => {
  const context = await sessionContext(c);
  if (context.user && !context.needsPasswordChange) return c.redirect("/venues");
  return { context, destination: internalDestination(c.req.query("next")) };
});
