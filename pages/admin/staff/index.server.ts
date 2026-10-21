import { defineHandler, type InferProps } from "void";
import { sessionContext } from "../../../shared/auth/session";
import { requirePermission } from "../../../shared/rbac";
import { listStaff } from "../../../shared/auth/staff";
export type Props = InferProps<typeof loader>;
export const loader = defineHandler(async (c) => {
  const context = await sessionContext(c);
  if (!context.user) return c.redirect("/login");
  if (context.needsPasswordChange) return c.redirect("/login");
  if (!context.activeVenue) return c.redirect("/venues");
  await requirePermission(c, "staff:manage");
  return { context, staff: await listStaff(c, context.activeVenue.id) };
});
