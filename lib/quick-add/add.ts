import { getAccounts, getDefaultAccountId } from "@/lib/account";
import { detectDirection } from "@/lib/bank-parsers/helpers";
import { getGroupedCategories } from "@/lib/category";
import { createTransactionRecord } from "@/lib/transaction-mutations";
import { UserError } from "@/lib/user-error";
import { parseQuickAdd, type QuickAddCategory } from "./parse";
import { pickCategory } from "./pick-category";

const EXAMPLE = "like “3000 fast food”";

function visibleCategories(): QuickAddCategory[] {
	return getGroupedCategories()
		.filter((group) => !group.hidden)
		.flatMap((group) =>
			group.categories
				.filter((category) => !category.hidden)
				.map(({ id, name }) => ({ id, name, isIncome: !!group.is_income })),
		);
}

async function categoryFromAi(text: string, categories: QuickAddCategory[]) {
	const [first, ...rest] = categories.map((category) => category.name);
	if (!first) throw new UserError("Add a budget category first.");
	let name: string | null;
	try {
		name = await pickCategory(text, [first, ...rest]);
	} catch (error) {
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

/** Adds a transaction from a short sentence. Amounts, dates, accounts and
 * category names are read by rules; the AI is only asked to pick a category
 * when the sentence names none. */
export async function addTransactionFromText(text: string, today?: Date) {
	const categories = visibleCategories();
	const accounts = (await getAccounts()).map(({ id, name }) => ({ id, name }));
	const parsed = parseQuickAdd(text, { categories, accounts, today });

	if (parsed.amount === null) {
		throw new UserError(`Start with an amount, ${EXAMPLE}.`);
	}
	const accountId = parsed.account?.id ?? (await getDefaultAccountId());
	if (!accountId) throw new UserError("Add an account first.");

	const category = parsed.category ?? (await categoryFromAi(text, categories));
	const deposit = !!category?.isIncome || detectDirection(text) === "income";

	const id = createTransactionRecord({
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
		account: accounts.find((account) => account.id === accountId)?.name ?? "",
		date: parsed.date,
	};
}
