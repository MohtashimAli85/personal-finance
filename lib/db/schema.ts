import { sql } from "drizzle-orm";
import {
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

// All money columns store integer minor units (cents/paisa) - see lib/money.ts.
// All date columns store a plain YYYY-MM-DD calendar date - see lib/date.ts.

export const accounts = sqliteTable("accounts", {
	id: text("id").primaryKey(),
	updated_at: integer("updated_at").notNull().default(0),
	deleted_at: integer("deleted_at"),
	name: text("name").notNull().unique(),
	account_type: text("account_type")
		.$type<"on_budget" | "off_budget">()
		.notNull()
		.default("on_budget"),
	closed_at: text("closed_at"),
	created_at: text("created_at").default(sql`(datetime('now'))`),
});

export const category_group = sqliteTable(
	"category_group",
	{
		id: text("id").primaryKey(),
		name: text("name").notNull().unique(),
		sort_order: integer("sort_order").notNull().default(0),
		is_income: integer("is_income", { mode: "boolean" })
			.notNull()
			.default(false),
		hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
		updated_at: integer("updated_at").notNull().default(0),
		deleted_at: integer("deleted_at"),
	},
	(table) => [
		uniqueIndex("idx_category_group_single_income")
			.on(table.is_income)
			.where(sql`is_income = 1`),
	],
);

export const categories = sqliteTable("categories", {
	id: text("id").primaryKey(),
	updated_at: integer("updated_at").notNull().default(0),
	deleted_at: integer("deleted_at"),
	name: text("name").notNull().unique(),
	group_id: text("group_id").references(() => category_group.id, {
		onDelete: "set null",
	}),
	sort_order: integer("sort_order").notNull().default(0),
	hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
	recurring_amount: integer("recurring_amount"),
});

export const transactions = sqliteTable(
	"transactions",
	{
		id: text("id").primaryKey(),
		account_id: text("account_id").references(() => accounts.id, {
			onDelete: "cascade",
		}),
		updated_at: integer("updated_at").notNull().default(0),
		deleted_at: integer("deleted_at"),
		category_id: text("category_id").references(() => categories.id, {
			onDelete: "set null",
		}),
		payment: integer("payment"),
		notes: text("notes"),
		date: text("date").notNull(),
		deposit: integer("deposit"),
		source: text("source").notNull().default("manual"),
		external_hash: text("external_hash"),
		// Fresh bank imports are inserted as "pending" with source "email" and
		// stay out of every balance, budget and total until accepted (see
		// lib/unreviewed-import.ts). Pending rows with any other source, e.g.
		// set by hand on a manual entry, count like cleared ones.
		status: text("status")
			.$type<"pending" | "cleared">()
			.notNull()
			.default("cleared"),
		// Links the two legs of a transfer between the user's own accounts.
		// Transfer legs carry no category and are excluded from income/expense
		// summaries and (for on-budget <-> on-budget transfers) budget activity.
		transfer_id: text("transfer_id"),
	},
	(table) => [
		index("idx_transactions_account").on(table.account_id),
		index("idx_transactions_date").on(table.date),
		index("idx_transactions_category_date").on(table.category_id, table.date),
		index("idx_transactions_status").on(table.status),
		index("idx_transactions_transfer").on(table.transfer_id),
		index("idx_transactions_source").on(table.source),
		uniqueIndex("idx_transactions_external_hash").on(table.external_hash),
	],
);

export const monthly_budgets = sqliteTable(
	"monthly_budgets",
	{
		category_id: text("category_id")
			.notNull()
			.references(() => categories.id, { onDelete: "cascade" }),
		month: text("month").notNull(),
		amount: integer("amount").notNull().default(0),
		updated_at: integer("updated_at").notNull().default(0),
		deleted_at: integer("deleted_at"),
		carryover: integer("carryover", { mode: "boolean" })
			.notNull()
			.default(false),
	},
	(table) => [
		primaryKey({ columns: [table.category_id, table.month] }),
		index("idx_monthly_budgets_month_category").on(
			table.month,
			table.category_id,
		),
	],
);

export const budget_months = sqliteTable("budget_months", {
	month: text("month").primaryKey(),
	updated_at: integer("updated_at").notNull().default(0),
	deleted_at: integer("deleted_at"),
	buffered: integer("buffered").notNull().default(0),
	recurring_filled: integer("recurring_filled", { mode: "boolean" })
		.notNull()
		.default(false),
});

export const gmail_messages = sqliteTable(
	"gmail_messages",
	{
		id: text("id").primaryKey(),
		thread_id: text("thread_id"),
		updated_at: integer("updated_at").notNull().default(0),
		deleted_at: integer("deleted_at"),
		history_id: text("history_id"),
		from: text("from"),
		subject: text("subject"),
		date: text("date"),
		internal_date: text("internal_date"),
		snippet: text("snippet"),
		body_text: text("body_text"),
		ai_parse: text("ai_parse"),
		received_at: text("received_at").default(sql`(datetime('now'))`),
		processed: integer("processed", { mode: "boolean" })
			.notNull()
			.default(false),
	},
	(table) => [
		index("idx_gmail_messages_internal_date").on(table.internal_date),
	],
);

// Bank emails whose transaction the user rejected, so a re-sync skips them.
export const rejected_bank_imports = sqliteTable("rejected_bank_imports", {
	external_hash: text("external_hash").primaryKey(),
	updated_at: integer("updated_at").notNull().default(0),
	deleted_at: integer("deleted_at"),
});

export const gmail_sync_state = sqliteTable("gmail_sync_state", {
	id: text("id").primaryKey(),
	history_id: text("history_id"),
	updated_at: text("updated_at").default(sql`(datetime('now'))`),
	deleted_at: integer("deleted_at"),
});

export const bank_sender_configs = sqliteTable(
	"bank_sender_configs",
	{
		id: text("id").primaryKey(),
		sender_email: text("sender_email").notNull().unique(),
		updated_at: integer("updated_at").notNull().default(0),
		deleted_at: integer("deleted_at"),
		account_name: text("account_name").notNull(),
		account_id: text("account_id").references(() => accounts.id, {
			onDelete: "set null",
		}),
		enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
		created_at: text("created_at").default(sql`(datetime('now'))`),
	},
	(table) => [index("idx_bank_sender_configs_enabled").on(table.enabled)],
);

export const app_settings = sqliteTable("app_settings", {
	key: text("key").primaryKey(),
	value: text("value").notNull(),
	updated_at: text("updated_at").default(sql`(datetime('now'))`),
	deleted_at: integer("deleted_at"),
});

export const goals = sqliteTable("goals", {
	id: text("id").primaryKey(),
	updated_at: integer("updated_at").notNull().default(0),
	deleted_at: integer("deleted_at"),
	name: text("name").notNull(),
	target_amount: integer("target_amount").notNull(),
	target_month: text("target_month"),
	category_id: text("category_id")
		.notNull()
		.unique()
		.references(() => categories.id, { onDelete: "cascade" }),
	notes: text("notes"),
	created_at: text("created_at").default(sql`(datetime('now'))`),
	achieved_at: text("achieved_at"),
	archived_at: text("archived_at"),
});

export const chats = sqliteTable(
	"chats",
	{
		id: text("id").primaryKey(),
		title: text("title"),
		created_at: text("created_at").default(sql`(datetime('now'))`),
		updated_at: text("updated_at").default(sql`(datetime('now'))`),
		deleted_at: integer("deleted_at"),
	},
	(table) => [index("idx_chats_updated_at").on(table.updated_at)],
);

export const chat_messages = sqliteTable(
	"chat_messages",
	{
		id: text("id").primaryKey(),
		chat_id: text("chat_id")
			.notNull()
			.references(() => chats.id, { onDelete: "cascade" }),
		updated_at: integer("updated_at").notNull().default(0),
		deleted_at: integer("deleted_at"),
		position: integer("position").notNull(),
		role: text("role").notNull(),
		parts: text("parts").notNull(),
		metadata: text("metadata"),
		created_at: text("created_at").default(sql`(datetime('now'))`),
	},
	(table) => [
		index("idx_chat_messages_chat").on(table.chat_id, table.position),
	],
);
