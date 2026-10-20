CREATE TABLE `account` (
	`id` text PRIMARY KEY NOT NULL,
	`accountId` text NOT NULL,
	`providerId` text NOT NULL,
	`userId` text NOT NULL,
	`accessToken` text,
	`refreshToken` text,
	`idToken` text,
	`accessTokenExpiresAt` integer,
	`refreshTokenExpiresAt` integer,
	`scope` text,
	`password` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`userId`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`venue_id` text NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`venue_id`) REFERENCES `venues`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "categories_name_check" CHECK(length(trim("categories"."name")) BETWEEN 1 AND 80),
	CONSTRAINT "categories_sort_check" CHECK(typeof("categories"."sort_order") = 'integer' AND "categories"."sort_order" BETWEEN 0 AND 9007199254740991)
);
--> statement-breakpoint
CREATE INDEX `categories_venue_sort_idx` ON `categories` (`venue_id`,`sort_order`);--> statement-breakpoint
CREATE UNIQUE INDEX `categories_venue_id_unique` ON `categories` (`venue_id`,`id`);--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`venue_id` text NOT NULL,
	`order_id` text NOT NULL,
	`product_id` text NOT NULL,
	`product_name` text NOT NULL,
	`category_id` text NOT NULL,
	`category_name` text NOT NULL,
	`unit_price_clp` integer NOT NULL,
	`qty_milli` integer NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`venue_id`,`order_id`) REFERENCES `orders`(`venue_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`venue_id`,`product_id`) REFERENCES `products`(`venue_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`venue_id`,`category_id`) REFERENCES `categories`(`venue_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "order_items_price_check" CHECK(typeof("order_items"."unit_price_clp") = 'integer' AND "order_items"."unit_price_clp" BETWEEN 0 AND 9007199254740991),
	CONSTRAINT "order_items_qty_check" CHECK(typeof("order_items"."qty_milli") = 'integer' AND "order_items"."qty_milli" BETWEEN 1 AND 9007199254740991),
	CONSTRAINT "order_items_notes_check" CHECK(length("order_items"."notes") <= 200)
);
--> statement-breakpoint
CREATE INDEX `order_items_venue_product_idx` ON `order_items` (`venue_id`,`product_id`);--> statement-breakpoint
CREATE INDEX `order_items_venue_category_idx` ON `order_items` (`venue_id`,`category_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `order_items_venue_order_id_unique` ON `order_items` (`venue_id`,`order_id`,`id`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`venue_id` text NOT NULL,
	`table_id` text NOT NULL,
	`status` text DEFAULT 'abierta' NOT NULL,
	`guests_count` integer DEFAULT 2 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`bill_requested_at` integer,
	`opened_by` text NOT NULL,
	`opened_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`closed_at` integer,
	`closed_by` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`venue_id`,`table_id`) REFERENCES `tables`(`venue_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`opened_by`,`venue_id`) REFERENCES `staff`(`user_id`,`venue_id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`closed_by`,`venue_id`) REFERENCES `staff`(`user_id`,`venue_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "orders_status_check" CHECK("orders"."status" IN ('abierta', 'cerrada')),
	CONSTRAINT "orders_guests_check" CHECK(typeof("orders"."guests_count") = 'integer' AND "orders"."guests_count" BETWEEN 1 AND 9007199254740991),
	CONSTRAINT "orders_notes_check" CHECK(length("orders"."notes") <= 200),
	CONSTRAINT "orders_closure_check" CHECK(("orders"."status" = 'abierta' AND "orders"."closed_at" IS NULL AND "orders"."closed_by" IS NULL) OR ("orders"."status" = 'cerrada' AND "orders"."closed_at" IS NOT NULL AND "orders"."closed_by" IS NOT NULL AND "orders"."closed_at" >= "orders"."opened_at"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_one_open_table_unique` ON `orders` (`venue_id`,`table_id`) WHERE "orders"."status" = 'abierta';--> statement-breakpoint
CREATE INDEX `orders_venue_status_idx` ON `orders` (`venue_id`,`status`,`opened_at`);--> statement-breakpoint
CREATE INDEX `orders_venue_table_status_idx` ON `orders` (`venue_id`,`table_id`,`status`);--> statement-breakpoint
CREATE INDEX `orders_venue_closed_idx` ON `orders` (`venue_id`,`closed_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `orders_venue_id_unique` ON `orders` (`venue_id`,`id`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`venue_id` text NOT NULL,
	`order_id` text NOT NULL,
	`split_id` text NOT NULL,
	`request_id` text NOT NULL,
	`method` text NOT NULL,
	`amount_clp` integer NOT NULL,
	`tip_clp` integer DEFAULT 0 NOT NULL,
	`reference` text,
	`user_id` text NOT NULL,
	`paid_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`venue_id`,`order_id`,`split_id`) REFERENCES `splits`(`venue_id`,`order_id`,`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`user_id`,`venue_id`) REFERENCES `staff`(`user_id`,`venue_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "payments_request_check" CHECK(length(trim("payments"."request_id")) BETWEEN 1 AND 200),
	CONSTRAINT "payments_method_check" CHECK("payments"."method" IN ('efectivo', 'tarjeta', 'transferencia')),
	CONSTRAINT "payments_amount_check" CHECK(typeof("payments"."amount_clp") = 'integer' AND "payments"."amount_clp" BETWEEN 0 AND 9007199254740991),
	CONSTRAINT "payments_tip_check" CHECK(typeof("payments"."tip_clp") = 'integer' AND "payments"."tip_clp" BETWEEN 0 AND 9007199254740991),
	CONSTRAINT "payments_total_check" CHECK("payments"."amount_clp" >= "payments"."tip_clp")
);
--> statement-breakpoint
CREATE INDEX `payments_venue_order_idx` ON `payments` (`venue_id`,`order_id`);--> statement-breakpoint
CREATE INDEX `payments_venue_paid_idx` ON `payments` (`venue_id`,`paid_at`);--> statement-breakpoint
CREATE INDEX `payments_user_venue_idx` ON `payments` (`user_id`,`venue_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payments_venue_request_unique` ON `payments` (`venue_id`,`request_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `payments_split_unique` ON `payments` (`split_id`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`venue_id` text NOT NULL,
	`category_id` text NOT NULL,
	`name` text NOT NULL,
	`price_clp` integer NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`venue_id`,`category_id`) REFERENCES `categories`(`venue_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "products_name_check" CHECK(length(trim("products"."name")) BETWEEN 1 AND 80),
	CONSTRAINT "products_price_check" CHECK(typeof("products"."price_clp") = 'integer' AND "products"."price_clp" BETWEEN 0 AND 9007199254740991),
	CONSTRAINT "products_active_check" CHECK("products"."active" IN (0, 1)),
	CONSTRAINT "products_sort_check" CHECK(typeof("products"."sort_order") = 'integer' AND "products"."sort_order" BETWEEN 0 AND 9007199254740991)
);
--> statement-breakpoint
CREATE INDEX `products_venue_category_idx` ON `products` (`venue_id`,`category_id`,`sort_order`);--> statement-breakpoint
CREATE UNIQUE INDEX `products_venue_id_unique` ON `products` (`venue_id`,`id`);--> statement-breakpoint
CREATE TABLE `session` (
	`id` text PRIMARY KEY NOT NULL,
	`expiresAt` integer NOT NULL,
	`token` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`ipAddress` text,
	`userAgent` text,
	`userId` text NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`userId`);--> statement-breakpoint
CREATE TABLE `split_items` (
	`venue_id` text NOT NULL,
	`order_id` text NOT NULL,
	`split_id` text NOT NULL,
	`order_item_id` text NOT NULL,
	`qty_milli` integer NOT NULL,
	PRIMARY KEY(`split_id`, `order_item_id`),
	FOREIGN KEY (`venue_id`,`order_id`,`split_id`) REFERENCES `splits`(`venue_id`,`order_id`,`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`venue_id`,`order_id`,`order_item_id`) REFERENCES `order_items`(`venue_id`,`order_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "split_items_qty_check" CHECK(typeof("split_items"."qty_milli") = 'integer' AND "split_items"."qty_milli" BETWEEN 1 AND 9007199254740991)
);
--> statement-breakpoint
CREATE INDEX `split_items_venue_order_item_idx` ON `split_items` (`venue_id`,`order_id`,`order_item_id`);--> statement-breakpoint
CREATE TABLE `splits` (
	`id` text PRIMARY KEY NOT NULL,
	`venue_id` text NOT NULL,
	`order_id` text NOT NULL,
	`kind` text NOT NULL,
	`parts` integer NOT NULL,
	`part_number` integer NOT NULL,
	`subtotal_clp` integer NOT NULL,
	`tip_clp` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'pendiente' NOT NULL,
	FOREIGN KEY (`venue_id`,`order_id`) REFERENCES `orders`(`venue_id`,`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "splits_kind_check" CHECK("splits"."kind" IN ('igual', 'por_producto')),
	CONSTRAINT "splits_status_check" CHECK("splits"."status" IN ('pendiente', 'pagada')),
	CONSTRAINT "splits_parts_check" CHECK(typeof("splits"."parts") = 'integer' AND "splits"."parts" BETWEEN 1 AND 9007199254740991),
	CONSTRAINT "splits_part_number_check" CHECK(typeof("splits"."part_number") = 'integer' AND "splits"."part_number" BETWEEN 1 AND "splits"."parts"),
	CONSTRAINT "splits_subtotal_check" CHECK(typeof("splits"."subtotal_clp") = 'integer' AND "splits"."subtotal_clp" BETWEEN 0 AND 9007199254740991),
	CONSTRAINT "splits_tip_check" CHECK(typeof("splits"."tip_clp") = 'integer' AND "splits"."tip_clp" BETWEEN 0 AND 9007199254740991)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `splits_venue_order_id_unique` ON `splits` (`venue_id`,`order_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `splits_order_part_unique` ON `splits` (`venue_id`,`order_id`,`part_number`);--> statement-breakpoint
CREATE TABLE `staff` (
	`user_id` text NOT NULL,
	`venue_id` text NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`venue_id`) REFERENCES `venues`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "staff_role_check" CHECK("staff"."role" IN ('mesero', 'caja', 'admin')),
	CONSTRAINT "staff_active_check" CHECK("staff"."active" IN (0, 1))
);
--> statement-breakpoint
CREATE INDEX `staff_venue_idx` ON `staff` (`venue_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `staff_user_venue_unique` ON `staff` (`user_id`,`venue_id`);--> statement-breakpoint
CREATE TABLE `tables` (
	`id` text PRIMARY KEY NOT NULL,
	`venue_id` text NOT NULL,
	`label` text NOT NULL,
	`zone` text DEFAULT 'salón' NOT NULL,
	`seats` integer DEFAULT 2 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`venue_id`) REFERENCES `venues`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "tables_label_check" CHECK(length(trim("tables"."label")) BETWEEN 1 AND 80),
	CONSTRAINT "tables_seats_check" CHECK(typeof("tables"."seats") = 'integer' AND "tables"."seats" BETWEEN 1 AND 9007199254740991),
	CONSTRAINT "tables_active_check" CHECK("tables"."active" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tables_venue_id_unique` ON `tables` (`venue_id`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tables_venue_label_unique` ON `tables` (`venue_id`,`label`);--> statement-breakpoint
CREATE TABLE `user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`emailVerified` integer NOT NULL,
	`image` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `venues` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`timezone` text DEFAULT 'America/Santiago' NOT NULL,
	`day_cutoff_minutes` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	CONSTRAINT "venues_name_check" CHECK(length(trim("venues"."name")) BETWEEN 1 AND 80),
	CONSTRAINT "venues_cutoff_check" CHECK(typeof("venues"."day_cutoff_minutes") = 'integer' AND "venues"."day_cutoff_minutes" BETWEEN 0 AND 1439)
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);