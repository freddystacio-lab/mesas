import type { MenuCategory, MenuProduct } from "../../../shared/validation/menu";
import type {
  CreateMenuCategoryInput,
  CreateMenuProductInput,
  UpdateMenuCategoryInput,
  UpdateMenuProductInput,
} from "../../../shared/validation/menu";
import { request } from "../auth/api";
import { staffVenueHeader } from "../../../shared/auth/contracts";

export type MenuListParams = { q?: string; category?: string; includeInactive?: boolean };

const venueHeaders = (venueId: string) => ({ [staffVenueHeader]: venueId });

export function listMenuCategories(venueId: string) {
  return request<{ categories: MenuCategory[] }>(
    "/api/menu/categories",
    "GET",
    undefined,
    venueHeaders(venueId),
  );
}
export function createMenuCategory(body: CreateMenuCategoryInput, venueId: string) {
  return request<{ category: MenuCategory }>(
    "/api/menu/categories",
    "POST",
    body,
    venueHeaders(venueId),
  );
}
export function updateMenuCategory(
  categoryId: string,
  body: UpdateMenuCategoryInput,
  venueId: string,
) {
  return request<{ category: MenuCategory }>(
    `/api/menu/categories/${encodeURIComponent(categoryId)}`,
    "PATCH",
    body,
    venueHeaders(venueId),
  );
}
export function deleteMenuCategory(categoryId: string, venueId: string) {
  return request<{ success: true }>(
    `/api/menu/categories/${encodeURIComponent(categoryId)}`,
    "DELETE",
    undefined,
    venueHeaders(venueId),
  );
}

export function listMenuProducts(params: MenuListParams, venueId: string) {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.category) search.set("category", params.category);
  if (params.includeInactive) search.set("includeInactive", "1");
  const suffix = search.size ? `?${search.toString()}` : "";
  return request<{ products: MenuProduct[] }>(
    `/api/menu/products${suffix}`,
    "GET",
    undefined,
    venueHeaders(venueId),
  );
}
export function createMenuProduct(body: CreateMenuProductInput, venueId: string) {
  return request<{ product: MenuProduct }>(
    "/api/menu/products",
    "POST",
    body,
    venueHeaders(venueId),
  );
}
export function updateMenuProduct(
  productId: string,
  body: UpdateMenuProductInput,
  venueId: string,
) {
  return request<{ product: MenuProduct }>(
    `/api/menu/products/${encodeURIComponent(productId)}`,
    "PATCH",
    body,
    venueHeaders(venueId),
  );
}
export function deleteMenuProduct(productId: string, venueId: string) {
  return request<{ success: true }>(
    `/api/menu/products/${encodeURIComponent(productId)}`,
    "DELETE",
    undefined,
    venueHeaders(venueId),
  );
}
