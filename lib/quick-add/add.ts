import { eq } from "drizzle-orm";
import { getAccounts, getDefaultAccountId } from "@/lib/account";
import { detectDirection } from "@/lib/bank-parsers/helpers";
import { db, withTransaction } from "@/lib/db";
import { categories as categoriesTable, category_group } from "@/lib/db/schema";
import { ensureIncomeCategories } from "@/lib/income-categories";
import { STARTING_BALANCE_CATEGORY } from "@/lib/starting-balance";
import { createTransactionRecord } from "@/lib/transaction-mutations";
import { UserError } from "@/lib/user-error";
import {
	type LearnedAlias,
	learnAliases,
	learnedAliases,
	resolveAliases,
} from "./aliases";
import {
	parseQuickAdd,
	type QuickAddAlias,
	type QuickAddCategory,
	type QuickAddParse,
} from "./parse";
import { splitQuickAddEntries } from "./split";

const EXAMPLE = "like “3000 fast food”";
const AMOUNT_ERROR = `Start with an amount, ${EXAMPLE}.`;
const ACCOUNT_ERROR = "Add an account first.";

export type AddedEntry = {
	id: string;
	amount: number;
	deposit: boolean;
	category: string;
	account: string;
	date: string;
};

export type QuickAddFailure = { text: string; message: string };

export type QuickAddDraft = {
	text: string;
	amount: number | null;
	date: string;
	notes: string | null;
	categoryId: string | null;
	categoryName: string | null;
	accountId: string | null;
	accountName: string | null;
	error: string | null;
};

export type QuickAddEntry = {
	text: string;
	categoryId: string | null;
	learn: boolean;
	amount?: number | null;
	accountId?: string | null;
};

type PickCategoryFn = (
	text: string,
	names: [string, ...string[]],
) => Promise<string | null>;

type QuickAddContext = {
	categories: QuickAddCategory[];
	accounts: { id: string; name: string }[];
	defaultAccountId: string | null;
	aliases: QuickAddAlias[];
	today: Date | undefined;
	pickCategory: PickCategoryFn | undefined;
};

async function visibleCategories(): Promise<QuickAddCategory[]> {
	const rows = await db
		.select({
			category_id: categoriesTable.id,
			category_name: categoriesTable.name,
			category_hidden: categoriesTable.hidden,
			group_is_income: category_group.is_income,
			group_hidden: category_group.hidden,
		})
		.from(category_group)
		.leftJoin(categoriesTable, eq(categoriesTable.group_id, category_group.id))
		.all();
	const result: QuickAddCategory[] = [];
	for (const row of rows) {
		if (row.category_id == null) continue;
		if (row.category_name === STARTING_BALANCE_CATEGORY) continue;
		if (row.group_hidden || row.category_hidden) continue;
		result.push({
			id: row.category_id,
			name: row.category_name ?? "",
			isIncome: !!row.group_is_income,
		});
	}
	return result;
}

async function loadContext(options?: {
	today?: Date;
	pickCategory?: PickCategoryFn;
}): Promise<QuickAddContext> {
	await ensureIncomeCategories();
	const categories = await visibleCategories();
	const accounts = (await getAccounts()).map(({ id, name }) => ({ id, name }));
	return {
		categories,
		accounts,
		defaultAccountId: await getDefaultAccountId(),
		aliases: resolveAliases(categories, await learnedAliases()),
		today: options?.today,
		pickCategory: options?.pickCategory,
	};
}

function parseEntry(text: string, ctx: QuickAddContext): QuickAddParse {
	return parseQuickAdd(text, {
		categories: ctx.categories,
		accounts: ctx.accounts,
		aliases: ctx.aliases,
		today: ctx.today,
	});
}

function accountIdOf(parsed: QuickAddParse, ctx: QuickAddContext) {
	return parsed.account?.id ?? ctx.defaultAccountId;
}

function noCategoryError(word: string | null) {
	return new UserError(
		word
			? `No "${word}" category. Add it in Budget, or turn on AI in Settings.`
			: `No category matched. Include a category name, ${EXAMPLE}, or turn on AI in Settings.`,
	);
}

async function categoryFromAi(
	text: string,
	ctx: QuickAddContext,
): Promise<QuickAddCategory | null> {
	const [first, ...rest] = ctx.categories.map((category) => category.name);
	if (!ctx.pickCategory || !first) return null;
	try {
		const name = await ctx.pickCategory(text, [first, ...rest]);
		return ctx.categories.find((category) => category.name === name) ?? null;
	} catch (error) {
		console.error("[quick-add] AI category pick failed:", error);
		return null;
	}
}

async function draftEntry(
	text: string,
	ctx: QuickAddContext,
): Promise<QuickAddDraft> {
	const parsed = parseEntry(text, ctx);
	const accountId = accountIdOf(parsed, ctx);
	const account = ctx.accounts.find((item) => item.id === accountId);
	const error =
		parsed.amount === null ? AMOUNT_ERROR : account ? null : ACCOUNT_ERROR;
	const category =
		parsed.category ?? (error ? null : await categoryFromAi(text, ctx));
	return {
		text,
		amount: parsed.amount,
		date: parsed.date,
		notes: parsed.notes,
		categoryId: category?.id ?? null,
		categoryName: category?.name ?? null,
		accountId: account?.id ?? null,
		accountName: account?.name ?? null,
		error,
	};
}

type PlannedWrite = {
	values: Parameters<typeof createTransactionRecord>[0];
	learn: LearnedAlias | null;
	summary: Omit<AddedEntry, "id">;
};

function planEntry(
	entry: QuickAddEntry,
	ctx: QuickAddContext,
): PlannedWrite | { message: string } {
	const parsed = parseEntry(entry.text, ctx);
	const amount = entry.amount ?? parsed.amount;
	if (amount === null) return { message: AMOUNT_ERROR };
	const account = ctx.accounts.find(
		({ id }) => id === (entry.accountId ?? accountIdOf(parsed, ctx)),
	);
	if (!account) return { message: ACCOUNT_ERROR };
	const category = ctx.categories.find(({ id }) => id === entry.categoryId);
	if (!category) return { message: "Pick a category first." };

	const deposit = category.isIncome || detectDirection(entry.text) === "income";
	const word = parsed.aliasWord ?? parsed.notes;
	return {
		values: {
			account_id: account.id,
			category_id: category.id,
			date: parsed.date,
			notes: parsed.notes,
			payment: deposit ? null : amount,
			deposit: deposit ? amount : null,
		},
		learn: entry.learn && word ? { word, categoryId: category.id } : null,
		summary: {
			amount,
			deposit,
			category: category.name,
			account: account.name,
			date: parsed.date,
		},
	};
}

async function writeEntries(entries: QuickAddEntry[], ctx: QuickAddContext) {
	const failed: QuickAddFailure[] = [];
	const writes: PlannedWrite[] = [];
	for (const entry of entries) {
		const plan = planEntry(entry, ctx);
		if ("message" in plan)
			failed.push({ text: entry.text, message: plan.message });
		else writes.push(plan);
	}
	if (writes.length === 0) return { added: [] as AddedEntry[], failed };

	const added = await withTransaction(async (tx) => {
		const created: AddedEntry[] = [];
		for (const write of writes) {
			const id = await createTransactionRecord(write.values, tx);
			created.push({ id, ...write.summary });
		}
		const learned = writes.flatMap((write) =>
			write.learn ? [write.learn] : [],
		);
		if (learned.length > 0) await learnAliases(learned, tx);
		return created;
	});
	return { added, failed };
}

export async function draftQuickAdd(
	text: string,
	options?: { today?: Date; pickCategory?: PickCategoryFn },
): Promise<QuickAddDraft[]> {
	const entries = splitQuickAddEntries(text);
	if (entries.length === 0) throw new UserError(AMOUNT_ERROR);
	const ctx = await loadContext(options);
	const drafts: QuickAddDraft[] = [];
	for (const entry of entries) drafts.push(await draftEntry(entry, ctx));
	return drafts;
}

export async function saveQuickAddEntries(entries: QuickAddEntry[]) {
	const ctx = await loadContext();
	return writeEntries(entries, ctx);
}

export async function addTransactionFromText(
	text: string,
	options?: { today?: Date; pickCategory?: PickCategoryFn },
): Promise<AddedEntry> {
	const ctx = await loadContext(options);
	const draft = await draftEntry(text, ctx);
	if (draft.error) throw new UserError(draft.error);
	if (!draft.categoryId) throw noCategoryError(draft.notes);
	const { added, failed } = await writeEntries(
		[{ text, categoryId: draft.categoryId, learn: false }],
		ctx,
	);
	const [entry] = added;
	if (!entry) {
		throw new UserError(
			failed[0]?.message ?? "Could not add this transaction.",
		);
	}
	return entry;
}
