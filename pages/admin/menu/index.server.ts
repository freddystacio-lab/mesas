import { defineHandler, defineHead, type InferProps } from "void";
import { sessionContext } from "../../../shared/auth/session";
import { requirePermission } from "../../../shared/rbac";
import { listMenuCategories, listMenuProducts } from "../../../routes/api/menu/_service";

export type Props = InferProps<typeof loader>;
export const loader = defineHandler(async (c) => {
  const context = await sessionContext(c);
  if (!context.user) return c.redirect("/login");
  if (context.needsPasswordChange) return c.redirect("/login");
  if (!context.activeVenue) return c.redirect("/venues");
  await requirePermission(c, "menu:manage");
  const venueId = context.activeVenue.id;
  return {
    context,
    categories: await listMenuCategories(c, venueId),
    products: await listMenuProducts(c, venueId, { includeInactive: true }),
  };
});

// Sin viewport, la emulación móvil usa un lienzo de 980 px y la UI táctil queda diminuta.
export const head = defineHead<Props>(() => ({
  title: "Menú del local",
  htmlAttrs: { lang: "es" },
  meta: [
    { name: "viewport", content: "width=device-width, initial-scale=1" },
    { name: "description", content: "Administración del menú por local: categorías y productos." },
  ],
}));
