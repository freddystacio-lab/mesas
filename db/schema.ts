// Auth: generado con Void 1.1.12; mantener nombres físicos y modos de fecha.
import { sql } from "void/db";
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  unique,
  uniqueIndex,
  type AnySQLiteColumn,
} from "void/schema-d1";

export const userTable = sqliteTable("user", {
  id: text("id").primaryKey().notNull(),
  name: text("name").notNull(),
  email: text("email").notNull().unique("user_email_unique"),
  emailVerified: integer("emailVerified", { mode: "boolean" }).notNull(),
  image: text("image"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).notNull(),
});

export const sessionTable = sqliteTable(
  "session",
  {
    id: text("id").primaryKey().notNull(),
    expiresAt: integer("expiresAt", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique("session_token_unique"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ipAddress"),
    userAgent: text("userAgent"),
    userId: text("userId")
      .notNull()
      .references(() => userTable["id"], { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table["userId"])],
);

export const accountTable = sqliteTable(
  "account",
  {
    id: text("id").primaryKey().notNull(),
    accountId: text("accountId").notNull(),
    providerId: text("providerId").notNull(),
    userId: text("userId")
      .notNull()
      .references(() => userTable["id"], { onDelete: "cascade" }),
    accessToken: text("accessToken"),
    refreshToken: text("refreshToken"),
    idToken: text("idToken"),
    accessTokenExpiresAt: integer("accessTokenExpiresAt", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refreshTokenExpiresAt", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("account_userId_idx").on(table["userId"])],
);

export const verificationTable = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey().notNull(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expiresAt", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table["identifier"])],
);

// El starter sigue usando esta tabla; su migración y sus datos se conservan.
export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);
const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);
const safeInteger = (column: AnySQLiteColumn, minimum = 0) =>
  sql`typeof(${column}) = 'integer' AND ${column} BETWEEN ${sql.raw(String(minimum))} AND 9007199254740991`;

export const venues = sqliteTable(
  "venues",
  {
    id: text("id").primaryKey().notNull(),
    name: text("name").notNull(),
    timezone: text("timezone").notNull().default("America/Santiago"),
    dayCutoffMinutes: integer("day_cutoff_minutes").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    check("venues_name_check", sql`length(trim(${t.name})) BETWEEN 1 AND 80`),
    check(
      "venues_cutoff_check",
      sql`typeof(${t.dayCutoffMinutes}) = 'integer' AND ${t.dayCutoffMinutes} BETWEEN 0 AND 1439`,
    ),
  ],
);

export const staff = sqliteTable(
  "staff",
  {
    userId: text("user_id").notNull(),
    venueId: text("venue_id").notNull(),
    role: text("role", { enum: ["mesero", "caja", "admin"] }).notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    unique("staff_user_venue_unique").on(t.userId, t.venueId),
    index("staff_venue_idx").on(t.venueId),
    foreignKey({
      name: "staff_user_fk",
      columns: [t.userId],
      foreignColumns: [userTable.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "staff_venue_fk",
      columns: [t.venueId],
      foreignColumns: [venues.id],
    }).onDelete("restrict"),
    check("staff_role_check", sql`${t.role} IN ('mesero', 'caja', 'admin')`),
    check("staff_active_check", sql`${t.active} IN (0, 1)`),
  ],
);

export const tables = sqliteTable(
  "tables",
  {
    id: text("id").primaryKey().notNull(),
    venueId: text("venue_id").notNull(),
    label: text("label").notNull(),
    zone: text("zone").notNull().default("salón"),
    seats: integer("seats").notNull().default(2),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    unique("tables_venue_id_unique").on(t.venueId, t.id),
    unique("tables_venue_label_unique").on(t.venueId, t.label),
    foreignKey({
      name: "tables_venue_fk",
      columns: [t.venueId],
      foreignColumns: [venues.id],
    }).onDelete("restrict"),
    check("tables_label_check", sql`length(trim(${t.label})) BETWEEN 1 AND 80`),
    check("tables_seats_check", safeInteger(t.seats, 1)),
    check("tables_active_check", sql`${t.active} IN (0, 1)`),
  ],
);

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey().notNull(),
    venueId: text("venue_id").notNull(),
    name: text("name").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    unique("categories_venue_id_unique").on(t.venueId, t.id),
    index("categories_venue_sort_idx").on(t.venueId, t.sortOrder),
    foreignKey({
      name: "categories_venue_fk",
      columns: [t.venueId],
      foreignColumns: [venues.id],
    }).onDelete("restrict"),
    check("categories_name_check", sql`length(trim(${t.name})) BETWEEN 1 AND 80`),
    check("categories_sort_check", safeInteger(t.sortOrder)),
  ],
);

export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey().notNull(),
    venueId: text("venue_id").notNull(),
    categoryId: text("category_id").notNull(),
    name: text("name").notNull(),
    priceClp: integer("price_clp").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [
    unique("products_venue_id_unique").on(t.venueId, t.id),
    index("products_venue_category_idx").on(t.venueId, t.categoryId, t.sortOrder),
    foreignKey({
      name: "products_category_fk",
      columns: [t.venueId, t.categoryId],
      foreignColumns: [categories.venueId, categories.id],
    }).onDelete("restrict"),
    check("products_name_check", sql`length(trim(${t.name})) BETWEEN 1 AND 80`),
    check("products_price_check", safeInteger(t.priceClp)),
    check("products_active_check", sql`${t.active} IN (0, 1)`),
    check("products_sort_check", safeInteger(t.sortOrder)),
  ],
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey().notNull(),
    venueId: text("venue_id").notNull(),
    tableId: text("table_id").notNull(),
    status: text("status", { enum: ["abierta", "cerrada"] })
      .notNull()
      .default("abierta"),
    guestsCount: integer("guests_count").notNull().default(2),
    notes: text("notes").notNull().default(""),
    billRequestedAt: integer("bill_requested_at", { mode: "timestamp_ms" }),
    openedBy: text("opened_by").notNull(),
    openedAt: integer("opened_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
    closedAt: integer("closed_at", { mode: "timestamp_ms" }),
    closedBy: text("closed_by"),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("orders_venue_id_unique").on(t.venueId, t.id),
    uniqueIndex("orders_one_open_table_unique")
      .on(t.venueId, t.tableId)
      .where(sql`${t.status} = 'abierta'`),
    index("orders_venue_status_idx").on(t.venueId, t.status, t.openedAt),
    index("orders_venue_table_status_idx").on(t.venueId, t.tableId, t.status),
    index("orders_venue_closed_idx").on(t.venueId, t.closedAt),
    foreignKey({
      name: "orders_table_fk",
      columns: [t.venueId, t.tableId],
      foreignColumns: [tables.venueId, tables.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "orders_opened_staff_fk",
      columns: [t.openedBy, t.venueId],
      foreignColumns: [staff.userId, staff.venueId],
    }).onDelete("restrict"),
    foreignKey({
      name: "orders_closed_staff_fk",
      columns: [t.closedBy, t.venueId],
      foreignColumns: [staff.userId, staff.venueId],
    }).onDelete("restrict"),
    check("orders_status_check", sql`${t.status} IN ('abierta', 'cerrada')`),
    check("orders_guests_check", safeInteger(t.guestsCount, 1)),
    check("orders_notes_check", sql`length(${t.notes}) <= 200`),
    check(
      "orders_closure_check",
      sql`(${t.status} = 'abierta' AND ${t.closedAt} IS NULL AND ${t.closedBy} IS NULL) OR (${t.status} = 'cerrada' AND ${t.closedAt} IS NOT NULL AND ${t.closedBy} IS NOT NULL AND ${t.closedAt} >= ${t.openedAt})`,
    ),
  ],
);

export const orderItems = sqliteTable(
  "order_items",
  {
    id: text("id").primaryKey().notNull(),
    venueId: text("venue_id").notNull(),
    orderId: text("order_id").notNull(),
    productId: text("product_id").notNull(),
    productName: text("product_name").notNull(),
    categoryId: text("category_id").notNull(),
    categoryName: text("category_name").notNull(),
    unitPriceClp: integer("unit_price_clp").notNull(),
    qtyMilli: integer("qty_milli").notNull(),
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    unique("order_items_venue_order_id_unique").on(t.venueId, t.orderId, t.id),
    index("order_items_venue_product_idx").on(t.venueId, t.productId),
    index("order_items_venue_category_idx").on(t.venueId, t.categoryId),
    foreignKey({
      name: "order_items_order_fk",
      columns: [t.venueId, t.orderId],
      foreignColumns: [orders.venueId, orders.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "order_items_product_fk",
      columns: [t.venueId, t.productId],
      foreignColumns: [products.venueId, products.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "order_items_category_fk",
      columns: [t.venueId, t.categoryId],
      foreignColumns: [categories.venueId, categories.id],
    }).onDelete("restrict"),
    check("order_items_price_check", safeInteger(t.unitPriceClp)),
    check("order_items_qty_check", safeInteger(t.qtyMilli, 1)),
    check("order_items_notes_check", sql`length(${t.notes}) <= 200`),
  ],
);

// Una fila por porción: parts es el total de porciones y partNumber su posición (1..parts).
export const splits = sqliteTable(
  "splits",
  {
    id: text("id").primaryKey().notNull(),
    venueId: text("venue_id").notNull(),
    orderId: text("order_id").notNull(),
    kind: text("kind", { enum: ["igual", "por_producto"] }).notNull(),
    parts: integer("parts").notNull(),
    partNumber: integer("part_number").notNull(),
    subtotalClp: integer("subtotal_clp").notNull(),
    tipClp: integer("tip_clp").notNull().default(0),
    status: text("status", { enum: ["pendiente", "pagada"] })
      .notNull()
      .default("pendiente"),
  },
  (t) => [
    unique("splits_venue_order_id_unique").on(t.venueId, t.orderId, t.id),
    unique("splits_order_part_unique").on(t.venueId, t.orderId, t.partNumber),
    foreignKey({
      name: "splits_order_fk",
      columns: [t.venueId, t.orderId],
      foreignColumns: [orders.venueId, orders.id],
    }).onDelete("restrict"),
    check("splits_kind_check", sql`${t.kind} IN ('igual', 'por_producto')`),
    check("splits_status_check", sql`${t.status} IN ('pendiente', 'pagada')`),
    check("splits_parts_check", safeInteger(t.parts, 1)),
    check(
      "splits_part_number_check",
      sql`typeof(${t.partNumber}) = 'integer' AND ${t.partNumber} BETWEEN 1 AND ${t.parts}`,
    ),
    check("splits_subtotal_check", safeInteger(t.subtotalClp)),
    check("splits_tip_check", safeInteger(t.tipClp)),
  ],
);

export const splitItems = sqliteTable(
  "split_items",
  {
    venueId: text("venue_id").notNull(),
    orderId: text("order_id").notNull(),
    splitId: text("split_id").notNull(),
    orderItemId: text("order_item_id").notNull(),
    qtyMilli: integer("qty_milli").notNull(),
  },
  (t) => [
    primaryKey({ name: "split_items_pk", columns: [t.splitId, t.orderItemId] }),
    index("split_items_venue_order_item_idx").on(t.venueId, t.orderId, t.orderItemId),
    foreignKey({
      name: "split_items_split_fk",
      columns: [t.venueId, t.orderId, t.splitId],
      foreignColumns: [splits.venueId, splits.orderId, splits.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "split_items_item_fk",
      columns: [t.venueId, t.orderId, t.orderItemId],
      foreignColumns: [orderItems.venueId, orderItems.orderId, orderItems.id],
    }).onDelete("restrict"),
    check("split_items_qty_check", safeInteger(t.qtyMilli, 1)),
  ],
);

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey().notNull(),
    venueId: text("venue_id").notNull(),
    orderId: text("order_id").notNull(),
    splitId: text("split_id").notNull(),
    requestId: text("request_id").notNull(),
    method: text("method", { enum: ["efectivo", "tarjeta", "transferencia"] }).notNull(),
    amountClp: integer("amount_clp").notNull(),
    tipClp: integer("tip_clp").notNull().default(0),
    reference: text("reference"),
    userId: text("user_id").notNull(),
    paidAt: integer("paid_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [
    unique("payments_venue_request_unique").on(t.venueId, t.requestId),
    unique("payments_split_unique").on(t.splitId),
    index("payments_venue_order_idx").on(t.venueId, t.orderId),
    index("payments_venue_paid_idx").on(t.venueId, t.paidAt),
    index("payments_user_venue_idx").on(t.userId, t.venueId),
    foreignKey({
      name: "payments_split_fk",
      columns: [t.venueId, t.orderId, t.splitId],
      foreignColumns: [splits.venueId, splits.orderId, splits.id],
    }).onDelete("restrict"),
    foreignKey({
      name: "payments_staff_fk",
      columns: [t.userId, t.venueId],
      foreignColumns: [staff.userId, staff.venueId],
    }).onDelete("restrict"),
    check("payments_request_check", sql`length(trim(${t.requestId})) BETWEEN 1 AND 200`),
    check("payments_method_check", sql`${t.method} IN ('efectivo', 'tarjeta', 'transferencia')`),
    check("payments_amount_check", safeInteger(t.amountClp)),
    check("payments_tip_check", safeInteger(t.tipClp)),
    check("payments_total_check", sql`${t.amountClp} >= ${t.tipClp}`),
  ],
);
