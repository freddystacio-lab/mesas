import { defineHandler, defineHead, type InferProps } from "void";
import { sessionContext } from "../../shared/auth/session";
import { requireVenue } from "../../shared/rbac";
import { listTablesOverview } from "../../routes/api/tables/_service";

export type Props = InferProps<typeof loader>;
// Lectura protegida: login obligatorio y local activo verificado en el servidor.
export const loader = defineHandler(async (c) => {
  const context = await sessionContext(c);
  if (!context.user) return c.redirect("/login");
  if (context.needsPasswordChange) return c.redirect("/login");
  if (!context.activeVenue) return c.redirect("/venues");
  const venue = await requireVenue(c);
  return {
    context,
    tables: await listTablesOverview(c, venue.venue.id, {}),
  };
});

// Sin viewport, la emulación móvil usa un lienzo de 980 px y la UI táctil queda diminuta.
export const head = defineHead<Props>(() => ({
  title: "Mapa de mesas",
  htmlAttrs: { lang: "es" },
  meta: [
    { name: "viewport", content: "width=device-width, initial-scale=1" },
    {
      name: "description",
      content: "Estado en vivo de las mesas del local: libre, ocupada o pidiendo la cuenta.",
    },
  ],
}));
