import { defineHandler, defineHead, type InferProps } from "void";
import { sessionContext } from "../../shared/auth/session";
import { requireVenue } from "../../shared/rbac";
import { listMenuCategories, listMenuProducts } from "../../routes/api/menu/_service";

export type Props = InferProps<typeof loader>;
export const loader = defineHandler(async (c) => {
  const context = await sessionContext(c);
  if (!context.user) return c.redirect("/login");
  if (context.needsPasswordChange) return c.redirect("/login");
  if (!context.activeVenue) return c.redirect("/venues");
  // Lectura abierta a todos los roles activos del local: solo productos activos.
  const venue = await requireVenue(c);
  return {
    context,
    categories: await listMenuCategories(c, venue.venue.id),
    products: await listMenuProducts(c, venue.venue.id, {}),
  };
});

// Sin viewport, la emulación móvil usa un lienzo de 980 px y la UI táctil queda diminuta.
export const head = defineHead<Props>(() => ({
  title: "Carta del local",
  htmlAttrs: { lang: "es" },
  meta: [
    { name: "viewport", content: "width=device-width, initial-scale=1" },
    { name: "description", content: "Consulta del menú activo del local." },
  ],
}));
