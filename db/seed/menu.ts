import type { SeedContext } from "void/seed";
import { hashPassword } from "better-auth/crypto";
import { DEVELOPMENT_VENUE_ID } from "./venues";

// Catálogo y fixtures de ejemplo, solo para el D1 local del desarrollo. Precios enteros CLP.
// IDs deterministas: `void db seed` reinicia la base, y repetir el módulo no duplica filas.
// Los datos NO son de producción; las contraseñas solo sirven en el entorno local de ejemplo.

type SeedCategory = { id: string; name: string; sortOrder: number };
type SeedProduct = {
  id: string;
  categoryId: string;
  name: string;
  priceClp: number;
  active: boolean;
  sortOrder: number;
};

export const seedCategories: SeedCategory[] = [
  { id: "dev-cat-bebidas", name: "Bebidas", sortOrder: 10 },
  { id: "dev-cat-cafes", name: "Cafés", sortOrder: 20 },
  { id: "dev-cat-sandwiches", name: "Sandwiches", sortOrder: 30 },
  { id: "dev-cat-pasteleria", name: "Pastelería", sortOrder: 40 },
  { id: "dev-cat-platos", name: "Platos del día", sortOrder: 50 },
];

export const seedProducts: SeedProduct[] = [
  // Bebidas
  {
    id: "dev-product-agua",
    categoryId: "dev-cat-bebidas",
    name: "Agua mineral 500 ml",
    priceClp: 1500,
    active: true,
    sortOrder: 10,
  },
  {
    id: "dev-product-gaseosa",
    categoryId: "dev-cat-bebidas",
    name: "Gaseosa 500 ml",
    priceClp: 2200,
    active: true,
    sortOrder: 20,
  },
  {
    id: "dev-product-jugo",
    categoryId: "dev-cat-bebidas",
    name: "Jugo natural naranja",
    priceClp: 3500,
    active: true,
    sortOrder: 30,
  },
  {
    id: "dev-product-cerveza",
    categoryId: "dev-cat-bebidas",
    name: "Cerveza artesanal 330 ml",
    priceClp: 5500,
    active: true,
    sortOrder: 40,
  },
  {
    id: "dev-product-limonada",
    categoryId: "dev-cat-bebidas",
    name: "Limonada con hierbas",
    priceClp: 3200,
    active: true,
    sortOrder: 50,
  },

  // Cafés
  {
    id: "dev-product-americano",
    categoryId: "dev-cat-cafes",
    name: "Café Americano",
    priceClp: 2900,
    active: true,
    sortOrder: 10,
  },
  {
    id: "dev-product-espresso",
    categoryId: "dev-cat-cafes",
    name: "Espresso doble",
    priceClp: 2700,
    active: true,
    sortOrder: 20,
  },
  {
    id: "dev-product-capuchino",
    categoryId: "dev-cat-cafes",
    name: "Café Capuchino",
    priceClp: 3900,
    active: true,
    sortOrder: 30,
  },
  {
    id: "dev-product-latte",
    categoryId: "dev-cat-cafes",
    name: "Latte de vainilla",
    priceClp: 4200,
    active: true,
    sortOrder: 40,
  },
  {
    id: "dev-product-moka",
    categoryId: "dev-cat-cafes",
    name: "Moka",
    priceClp: 4400,
    active: false,
    sortOrder: 50,
  },

  // Sandwiches
  {
    id: "dev-product-completo",
    categoryId: "dev-cat-sandwiches",
    name: "Completo italiano",
    priceClp: 4300,
    active: true,
    sortOrder: 10,
  },
  {
    id: "dev-product-queso",
    categoryId: "dev-cat-sandwiches",
    name: "Sándwich de queso y palta",
    priceClp: 5600,
    active: true,
    sortOrder: 20,
  },
  {
    id: "dev-product-ave",
    categoryId: "dev-cat-sandwiches",
    name: "Sándwich de ave y palta",
    priceClp: 6900,
    active: true,
    sortOrder: 30,
  },
  {
    id: "dev-product-jamones",
    categoryId: "dev-cat-sandwiches",
    name: "Sándwich de jamones",
    priceClp: 6200,
    active: true,
    sortOrder: 40,
  },

  // Pastelería
  {
    id: "dev-product-kuchen",
    categoryId: "dev-cat-pasteleria",
    name: "Kuchen de manzana",
    priceClp: 3100,
    active: true,
    sortOrder: 10,
  },
  {
    id: "dev-product-brownie",
    categoryId: "dev-cat-pasteleria",
    name: "Brownie con nueces",
    priceClp: 3300,
    active: true,
    sortOrder: 20,
  },
  {
    id: "dev-product-tarta",
    categoryId: "dev-cat-pasteleria",
    name: "Tartaleta de limón",
    priceClp: 3800,
    active: true,
    sortOrder: 30,
  },
  {
    id: "dev-product-croissant",
    categoryId: "dev-cat-pasteleria",
    name: "Croissant de mantequilla",
    priceClp: 2400,
    active: true,
    sortOrder: 40,
  },

  // Platos del día
  {
    id: "dev-product-cazuela",
    categoryId: "dev-cat-platos",
    name: "Cazuela de vacuno",
    priceClp: 9900,
    active: true,
    sortOrder: 10,
  },
  {
    id: "dev-product-ensalada",
    categoryId: "dev-cat-platos",
    name: "Ensalada caprese",
    priceClp: 8600,
    active: true,
    sortOrder: 20,
  },
  {
    id: "dev-product-pasto",
    categoryId: "dev-cat-platos",
    name: "Pasta al pesto",
    priceClp: 8900,
    active: true,
    sortOrder: 30,
  },
];

export async function seedMenu(context: SeedContext<typeof import("../schema")>): Promise<void> {
  const { db, schema } = context;
  await db
    .insert(schema.categories)
    .values(seedCategories.map((category) => ({ ...category, venueId: DEVELOPMENT_VENUE_ID })))
    .onConflictDoNothing();
  await db
    .insert(schema.products)
    .values(seedProducts.map((product) => ({ ...product, venueId: DEVELOPMENT_VENUE_ID })))
    .onConflictDoNothing();
  await seedMenuIsolation(context);
}

export const ISOLATION_VENUE_ID = "dev-venue-local-b";
export const ISOLATION_ADMIN = {
  id: "dev-user-local-b",
  email: "local-b@mesas.invalid",
  password: "Otro-Local-Ejemplo-2026!",
} as const;
export const DEVELOPMENT_WAITER = {
  id: "dev-user-mesero",
  email: "mesero@mesas.invalid",
  password: "Mesero-Ejemplo-2026!",
} as const;

/**
 * Datos de aislamiento sintéticos: un local ajeno con un producto que NUNCA debe ser
 * visible ni editable desde el local principal, y un mesero activo que solo consulta.
 * Las contraseñas sirven únicamente en la base de ejemplo de `void db seed`.
 */
async function seedMenuIsolation({
  db,
  schema,
}: SeedContext<typeof import("../schema")>): Promise<void> {
  const now = new Date();
  await db
    .insert(schema.venues)
    .values({ id: ISOLATION_VENUE_ID, name: "Local B de ejemplo" })
    .onConflictDoNothing();
  await db
    .insert(schema.categories)
    .values([
      { id: "dev-cat-localb", venueId: ISOLATION_VENUE_ID, name: "Carta de Local B", sortOrder: 0 },
    ])
    .onConflictDoNothing();
  await db
    .insert(schema.products)
    .values([
      {
        id: "dev-product-localb",
        venueId: ISOLATION_VENUE_ID,
        categoryId: "dev-cat-localb",
        name: "Café exclusivo de Local B",
        priceClp: 4200,
        active: true,
        sortOrder: 0,
      },
    ])
    .onConflictDoNothing();
  for (const person of [
    { ...ISOLATION_ADMIN, venueId: ISOLATION_VENUE_ID, role: "admin" as const },
    { ...DEVELOPMENT_WAITER, venueId: DEVELOPMENT_VENUE_ID, role: "mesero" as const },
  ]) {
    await db
      .insert(schema.userTable)
      .values({
        id: person.id,
        name: `Cuenta de ejemplo (${person.id})`,
        email: person.email,
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
    await db
      .insert(schema.accountTable)
      .values({
        id: `dev-account-${person.id}`,
        accountId: person.id,
        providerId: "credential",
        userId: person.id,
        password: await hashPassword(person.password),
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
    await db
      .insert(schema.staff)
      .values({ userId: person.id, venueId: person.venueId, role: person.role })
      .onConflictDoNothing();
  }
}
