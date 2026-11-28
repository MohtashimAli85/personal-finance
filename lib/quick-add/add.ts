import { eq } from "drizzle-orm";
import { getAccounts, getDefaultAccountId } from "@/lib/account";
import { detectDirection } from "@/lib/bank-parsers/helpers";
import { db } from "@/lib/db";
import { categories as categoriesTable, category_group } from "@/lib/db/schema";
import { createTransactionRecord } from "@/lib/transaction-mutations";
import { UserError } from "@/lib/user-error";
import { parseQuickAdd, type QuickAddCategory } from "./parse";
import { splitQuickAddEntries } from "./split";

const EXAMPLE = "like “3000 fast food”";

export type AddedEntry = {
	id: string;
	amount: number;
	deposit: boolean;
	category: string;
	account: string;
	date: string;
};

export type QuickAddFailure = { text: string; message: string };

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
		if (row.group_hidden || row.category_hidden) continue;
		result.push({
			id: row.category_id,
			name: row.category_name ?? "",
			isIncome: !!row.group_is_income,
		});
	}
	return result;
}

type PickCategoryFn = (
	text: string,
	names: [string, ...string[]],
) => Promise<string | null>;

async function categoryFromAi(
	text: string,
	categories: QuickAddCategory[],
	pickCategoryFn: PickCategoryFn,
) {
	const [first, ...rest] = categories.map((category) => category.name);
	if (!first) throw new UserError("Add a budget category first.");
	let name: string | null;
	try {
		name = await pickCategoryFn(text, [first, ...rest]);
	} catch (error) {
		if (error instanceof UserError) throw error;
		console.error("[quick-add] AI category pick failed:", error);
		throw new UserError(
			`The AI couldn't pick a category. Include a category name, ${EXAMPLE}.`,
		);
	}
	if (name === null) {
		throw new UserError(
			`No category matched. Include a category name, ${EXAMPLE}, or set up AI in Settings.`,
		);
	}
	return categories.find((category) => category.name === name) ?? null;
}

type QuickAddContext = {
	categories: QuickAddCategory[];
	accounts: { id: string; name: string }[];
	defaultAccountId: string | null;
	today: Date | undefined;
	pickCategory: PickCategoryFn | undefined;
};

async function addOne(text: string, ctx: QuickAddContext): Promise<AddedEntry> {
	const parsed = parseQuickAdd(text, {
		categories: ctx.categories,
		accounts: ctx.accounts,
		today: ctx.today,
	});

	if (parsed.amount === null) {
		throw new UserError(`Start with an amount, ${EXAMPLE}.`);
	}
	const accountId = parsed.account?.id ?? ctx.defaultAccountId;
	if (!accountId) throw new UserError("Add an account first.");

	let category = parsed.category;
	if (!category) {
		if (!ctx.pickCategory) {
			throw new UserError(
				`No category matched. Include a category name, ${EXAMPLE}.`,
			);
		}
		category = await categoryFromAi(text, ctx.categories, ctx.pickCategory);
	}
	const deposit = !!category?.isIncome || detectDirection(text) === "income";

	const id = await createTransactionRecord({
		account_id: accountId,
		category_id: category?.id ?? null,
		date: parsed.date,
		notes: parsed.notes,
		payment: deposit ? null : parsed.amount,
		deposit: deposit ? parsed.amount : null,
	});

	return {
		id,
		amount: parsed.amount,
		deposit,
		category: category?.name ?? "Uncategorized",
		account:
			ctx.accounts.find((account) => account.id === accountId)?.name ?? "",
		date: parsed.date,
	};
}

async function loadContext(options?: {
	today?: Date;
	pickCategory?: PickCategoryFn;
}): Promise<QuickAddContext> {
	const categories = await visibleCategories();
	const accounts = (await getAccounts()).map(({ id, name }) => ({ id, name }));
	return {
		categories,
		accounts,
		defaultAccountId: await getDefaultAccountId(),
		today: options?.today,
		pickCategory: options?.pickCategory,
	};
}

/** Adds a transaction from a short sentence. Amounts, dates, accounts and
 * category names are read by rules; the AI is only asked to pick a category
 * when the sentence names none. */
export async function addTransactionFromText(
	text: string,
	options?: { today?: Date; pickCategory?: PickCategoryFn },
) {
	const ctx = await loadContext(options);
	return addOne(text, ctx);
}

export async function addTransactionsFromText(
	text: string,
	options?: { today?: Date; pickCategory?: PickCategoryFn },
) {
	const entries = splitQuickAddEntries(text);
	if (entries.length === 0) {
		throw new UserError(`Start with an amount, ${EXAMPLE}.`);
	}
	const ctx = await loadContext(options);
	const added: AddedEntry[] = [];
	const failed: QuickAddFailure[] = [];
	for (const entry of entries) {
		try {
			added.push(await addOne(entry, ctx));
		} catch (error) {
			failed.push({
				text: entry,
				message:
					error instanceof UserError
						? error.message
						: "Could not add this transaction.",
			});
		}
	}
	return { added, failed };
}
