import { describe, expect, it } from "vitest";
import * as v from "valibot";
import {
  createMenuCategorySchema,
  createMenuProductSchema,
  menuListQuerySchema,
  normalizeMenuSearch,
  updateMenuCategorySchema,
  updateMenuProductSchema,
} from "./menu";

describe("contratos de entrada del menú", () => {
  it("crea categoría con nombre recortado y orden opcional", () => {
    const parsed = v.parse(createMenuCategorySchema, { name: "  Cafés  " });
    expect(parsed).toEqual({ name: "Cafés" });
  });

  it("rechaza nombre vacío, largo y campos extra", () => {
    expect(v.safeParse(createMenuCategorySchema, { name: "   " }).success).toBe(false);
    expect(v.safeParse(createMenuCategorySchema, { name: "x".repeat(81) }).success).toBe(false);
    for (const extra of [
      { name: "Bebidas", venueId: "otro-local" },
      { name: "Bebidas", id: "dev-cat-b" },
      { name: "Bebidas", sortOrder: "5" },
    ]) {
      expect(v.safeParse(createMenuCategorySchema, extra).success).toBe(false);
    }
  });

  it("actualiza categoría solo si envía al menos un campo", () => {
    expect(v.safeParse(updateMenuCategorySchema, {}).success).toBe(false);
    expect(v.safeParse(updateMenuCategorySchema, { name: "Nuevo", sortOrder: 5 }).success).toBe(
      true,
    );
    expect(v.safeParse(updateMenuCategorySchema, { name: "Nuevo", venueId: "x" }).success).toBe(
      false,
    );
  });

  it("precio válido: entero no negativo en CLP", () => {
    const parsed = v.parse(createMenuProductSchema, {
      name: "Café Americano",
      priceClp: 6900,
      categoryId: "dev-cat-cafes",
    });
    expect(parsed.priceClp).toBe(6900);
    expect(parsed).not.toHaveProperty("active");
    expect(
      v.safeParse(createMenuProductSchema, {
        name: "Café Americano",
        priceClp: 0,
        categoryId: "dev-cat-cafes",
      }).success,
    ).toBe(true);
  });

  it("precio decimal, negativo, vacío y no numérico → error", () => {
    for (const priceClp of [6900.5, -1, "6900", Number.NaN, 0.0001]) {
      const result = v.safeParse(createMenuProductSchema, {
        name: "Producto",
        priceClp,
        categoryId: "dev-cat-cafes",
      });
      expect(result.success, `priceClp=${String(priceClp)} debe fallar`).toBe(false);
    }
  });

  it("nombre vacío y campos extra del producto → error", () => {
    for (const body of [
      { name: "", priceClp: 1000, categoryId: "dev-cat-cafes" },
      { name: "  ", priceClp: 1000, categoryId: "dev-cat-cafes" },
      { name: "Producto", priceClp: 1000, categoryId: "local ajeno!" },
      { name: "Producto", priceClp: 1000, categoryId: "dev-cat-cafes", venueId: "otro-local" },
      { name: "Producto", priceClp: 1000, categoryId: "dev-cat-cafes", id: "otro" },
    ]) {
      expect(v.safeParse(createMenuProductSchema, body).success).toBe(false);
    }
  });

  it("actualización de producto exige al menos un campo y rechaza extras", () => {
    expect(v.safeParse(updateMenuProductSchema, {}).success).toBe(false);
    expect(v.safeParse(updateMenuProductSchema, { active: false }).success).toBe(true);
    expect(v.safeParse(updateMenuProductSchema, { active: "false", priceClp: 100 }).success).toBe(
      false,
    );
    expect(v.safeParse(updateMenuProductSchema, { priceClp: 1.5 }).success).toBe(false);
    expect(v.safeParse(updateMenuProductSchema, { priceClp: 100, venueId: "x" }).success).toBe(
      false,
    );
  });

  it("sortOrder y priceClp solo enteros seguros no negativos", () => {
    for (const bad of [-1, 1.2, 2 ** 53]) {
      expect(v.safeParse(createMenuCategorySchema, { name: "X", sortOrder: bad }).success).toBe(
        false,
      );
    }
    expect(v.safeParse(createMenuCategorySchema, { name: "X", sortOrder: 0 }).success).toBe(true);
  });
});

describe("consulta de productos con la API", () => {
  it("includeInactive solo admite ausencia o 1", () => {
    expect(v.safeParse(menuListQuerySchema, {}).success).toBe(true);
    expect(v.safeParse(menuListQuerySchema, { includeInactive: "1" }).success).toBe(true);
    for (const bad of ["true", "0", "2"]) {
      expect(v.safeParse(menuListQuerySchema, { includeInactive: bad }).success).toBe(false);
    }
  });

  it("q y category son cadenas opcionales acotadas y sin campos extra", () => {
    expect(v.safeParse(menuListQuerySchema, { q: "cafe", category: "dev-cat-cafes" }).success).toBe(
      true,
    );
    expect(v.safeParse(menuListQuerySchema, { q: "a".repeat(81) }).success).toBe(false);
    expect(v.safeParse(menuListQuerySchema, { category: "local ajeno!" }).success).toBe(false);
    expect(v.safeParse(menuListQuerySchema, { venueId: "otro-local" }).success).toBe(false);
  });
});

describe("normalización de búsqueda", () => {
  it("cafe encuentra Café: sin acentos y en minúsculas", () => {
    expect(normalizeMenuSearch("Café Americano")).toBe("cafe americano");
    expect(normalizeMenuSearch("cafe")).toBe("cafe");
    expect(normalizeMenuSearch("CAFÉ")).toBe("cafe");
    expect(normalizeMenuSearch("Sándwich")).toBe("sandwich");
    expect(normalizeMenuSearch("Pastelería")).toBe("pasteleria");
    expect(normalizeMenuSearch("CAFÉ").includes(normalizeMenuSearch("cafe"))).toBe(true);
  });
});
