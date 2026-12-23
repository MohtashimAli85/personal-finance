import { and, eq, isNull } from "drizzle-orm";
import { getAccounts, getDefaultAccountId } from "@/lib/account";
import {
	BANK_CHARGES_CATEGORY,
	BANK_FEE_TITLE,
	detectDirection,
	FALLBACK_TITLE,
} from "@/lib/bank-parsers/helpers";
import { toDateKey } from "@/lib/date";
import { db, withTransaction } from "@/lib/db";
import {
	categories as categoriesTable,
	category_group,
	transactions,
} from "@/lib/db/schema";
import { ensureIncomeCategories } from "@/lib/income-categories";
import { fromCents, toCents } from "@/lib/money";
import { STARTING_BALANCE_CATEGORY } from "@/lib/starting-balance";
import { createTransactionRecord } from "@/lib/transaction-mutations";
import { UserError } from "@/lib/user-error";
import {
	type LearnedAlias,
	learnAliases,
	learnedAliases,
	resolveAliases,
} from "./aliases";
import { readBankMessage } from "./bank-message";
import {
	parseQuickAdd,
	type QuickAddAlias,
	type QuickAddCategory,
	type QuickAddParse,
} from "./parse";
import { splitQuickAddEntries } from "./split";
import { splitBankMessages } from "./split-bank-messages";

const EXAMPLE = "like “3000 fast food”";
const AMOUNT_ERROR = `Start with an amount, ${EXAMPLE}.`;
const ACCOUNT_ERROR = "Add an account first.";
const AI_PAYEE_CHARS = 60;
const NO_PAYMENT_ERROR = `Couldn't find a payment in this message. Type it instead, ${EXAMPLE}.`;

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
	bankMessage?: boolean;
	bankFee?: boolean;
	income?: boolean;
	incomeText?: boolean;
	alreadyAdded?: boolean;
	skipped?: number;
};

export type QuickAddEntry = {
	text: string;
	categoryId: string | null;
	learn: boolean;
	amount?: number | null;
	accountId?: string | null;
	bankMessage?: boolean;
	bankFee?: boolean;
	date?: string;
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
	const incomeText = detectDirection(text) === "income";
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
		income: incomeText || !!category?.isIncome,
		incomeText,
	};
}

type PlannedWrite = {
	values: Parameters<typeof createTransactionRecord>[0];
	learn: LearnedAlias | null;
	summary: Omit<AddedEntry, "id">;
};

function buildWrite({
	account,
	category,
	amount,
	date,
	notes,
	deposit,
	learn,
}: {
	account: { id: string; name: string };
	category: QuickAddCategory;
	amount: number;
	date: string;
	notes: string | null;
	deposit: boolean;
	learn: LearnedAlias | null;
}): PlannedWrite {
	return {
		values: {
			account_id: account.id,
			category_id: category.id,
			date,
			notes,
			payment: deposit ? null : amount,
			deposit: deposit ? amount : null,
		},
		learn,
		summary: {
			amount,
			deposit,
			category: category.name,
			account: account.name,
			date,
		},
	};
}

function planEntry(
	entry: QuickAddEntry,
	ctx: QuickAddContext,
): PlannedWrite | { message: string } {
	if (entry.bankMessage) return planBankEntry(entry, ctx);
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
	return buildWrite({
		account,
		category,
		amount,
		date: parsed.date,
		notes: parsed.notes,
		deposit,
		learn: entry.learn && word ? { word, categoryId: category.id } : null,
	});
}

function planBankEntry(
	entry: QuickAddEntry,
	ctx: QuickAddContext,
): PlannedWrite | { message: string } {
	const reading = readBankMessage(
		entry.text,
		entry.date ?? toDateKey(ctx.today ?? new Date()),
	);
	if (!reading) return { message: NO_PAYMENT_ERROR };
	const amount =
		entry.amount ??
		toCents(entry.bankFee ? (reading.fee ?? 0) : reading.amount);
	if (!amount) return { message: AMOUNT_ERROR };
	const payee = entry.bankFee ? BANK_FEE_TITLE : reading.description;
	const parsed = parseEntry(payee, ctx);
	const account = ctx.accounts.find(
		({ id }) => id === (entry.accountId ?? accountIdOf(parsed, ctx)),
	);
	if (!account) return { message: ACCOUNT_ERROR };
	const category = ctx.categories.find(({ id }) => id === entry.categoryId);
	if (!category) return { message: "Pick a category first." };

	const word = parsed.aliasWord ?? parsed.notes;
	const learnable = entry.learn && !entry.bankFee && payee !== FALLBACK_TITLE;
	return buildWrite({
		account,
		category,
		amount,
		date: toDateKey(reading.date),
		notes: payee,
		deposit: !entry.bankFee && reading.type === "income",
		learn: learnable && word ? { word, categoryId: category.id } : null,
	});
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

async function isAlreadyAdded(row: {
	amount: number;
	date: string;
	notes: string;
	income: boolean;
}) {
	const found = await db
		.select({ id: transactions.id })
		.from(transactions)
		.where(
			and(
				isNull(transactions.deleted_at),
				eq(transactions.date, row.date),
				eq(transactions.notes, row.notes),
				eq(
					row.income ? transactions.deposit : transactions.payment,
					row.amount,
				),
			),
		)
		.limit(1)
		.get();
	return !!found;
}

async function draftBankMessage(
	text: string,
	localDay: string,
	ctx: QuickAddContext,
): Promise<QuickAddDraft[]> {
	const reading = readBankMessage(text, localDay);
	if (!reading) throw new UserError(NO_PAYMENT_ERROR);
	const payee = reading.description;
	const amount = toCents(reading.amount);
	const date = toDateKey(reading.date);
	const parsed = parseEntry(payee, ctx);
	const account = ctx.accounts.find(
		({ id }) => id === accountIdOf(parsed, ctx),
	);
	const error = account ? null : ACCOUNT_ERROR;
	const aiText = `${fromCents(amount)} ${payee.slice(0, AI_PAYEE_CHARS)}`;
	const category =
		parsed.category ?? (error ? null : await categoryFromAi(aiText, ctx));
	const income = reading.type === "income";
	const alreadyAdded = await isAlreadyAdded({
		amount,
		date,
		notes: payee,
		income,
	});
	const drafts: QuickAddDraft[] = [
		{
			text,
			amount,
			date,
			notes: payee,
			categoryId: category?.id ?? null,
			categoryName: category?.name ?? null,
			accountId: account?.id ?? null,
			accountName: account?.name ?? null,
			error,
			bankMessage: true,
			income,
			alreadyAdded,
		},
	];
	if (reading.fee) {
		const charges = ctx.categories.find(
			({ name }) => name === BANK_CHARGES_CATEGORY,
		);
		const fee = toCents(reading.fee);
		drafts.push({
			text,
			amount: fee,
			date,
			notes: BANK_FEE_TITLE,
			categoryId: charges?.id ?? null,
			categoryName: charges?.name ?? null,
			accountId: account?.id ?? null,
			accountName: account?.name ?? null,
			error,
			bankMessage: true,
			bankFee: true,
			income: false,
			alreadyAdded:
				alreadyAdded &&
				(await isAlreadyAdded({
					amount: fee,
					date,
					notes: BANK_FEE_TITLE,
					income: false,
				})),
		});
	}
	return drafts;
}

async function draftBankMessages(
	text: string,
	ctx: QuickAddContext,
): Promise<QuickAddDraft[]> {
	const localDay = toDateKey(ctx.today ?? new Date());
	const { messages, skipped } = splitBankMessages(text, localDay);
	if (messages.length === 0) throw new UserError(NO_PAYMENT_ERROR);
	const drafts: QuickAddDraft[] = [];
	for (const message of messages) {
		drafts.push(...(await draftBankMessage(message, localDay, ctx)));
	}
	return drafts.map((draft) => ({ ...draft, skipped }));
}

export async function draftQuickAdd(
	text: string,
	options?: {
		today?: Date;
		pickCategory?: PickCategoryFn;
		bankMessage?: boolean;
	},
): Promise<QuickAddDraft[]> {
	if (options?.bankMessage) {
		return draftBankMessages(text, await loadContext(options));
	}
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
