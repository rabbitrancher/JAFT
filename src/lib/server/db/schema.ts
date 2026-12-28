import { accountTypes } from "$lib/types/accounts";
import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
import { formatLocalDate } from "$lib/utils/format";

export const categories = sqliteTable("categories", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	name: text("name").notNull().unique(),
});

export const accounts = sqliteTable("accounts", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	name: text("name").notNull().unique(),
	type: text("type", { enum: accountTypes }).notNull().default("checking"),
	startingBalance: integer("starting_balance").notNull().default(0), // cents
	archived: integer("archived", { mode: "boolean" }).notNull().default(false),
});

export const entries = sqliteTable("entries", {
	id: integer("id").primaryKey({ autoIncrement: true }),
	amount: integer("amount").notNull(), // cents
	type: text("type", { enum: ["income", "expense", "transfer"] }).notNull(),
	category_id: integer("category_id").references(() => categories.id),
	account_id: integer("account_id")
		.notNull()
		.references(() => accounts.id),
	to_account_id: integer("to_account_id").references(() => accounts.id),
	description: text("description"),
	notes: text("notes"),
	date: text("date")
		.notNull()
		.$defaultFn(() => formatLocalDate(new Date())),
	created_at: text("created_at")
		.notNull()
		.$defaultFn(() => new Date().toISOString()),
});
