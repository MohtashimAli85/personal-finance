"use server";
import { z } from "zod";
import { serializeCSV } from "@/lib/csv";
import { type ImportRow, importCsvRows, planImport } from "@/lib/csv-import";
import { fromCents } from "@/lib/money";
import { draftQuickAdd, saveQuickAddEntries } from "@/lib/quick-add/add";
import { pickCategory } from "@/lib/quick-add/pick-category";
import { serverAction } from "@/lib/server-action";
import { getTransactions } from "@/lib/transaction";
import {
	bulkUpdateTransactionCategory,
	bulkUpdateTransactionStatus,
	createTransactionRecord,
	createTransferRecord,
	deleteTransactionRecords,
	type TransactionPatch,
	updateTransactionRecord,
} from "@/lib/transaction-mutations";
import { restoreDeleted, stashDeleted } from "@/lib/transaction-undo";
import {
	cents,
	dateKey,
	id,
	optionalId,
	positiveCents,
} from "@/lib/validation";

const amountOrNull = cents.transform((value) => Math.abs(value) || null);
const optionalText = z
	.string()
	.nullish()
	.transform((value) => value || null);

const editSchema = z.discriminatedUnion("column", [
	z.object({ id, column: z.literal("account_id"), value: optionalId }),
	z.object({ id, column: z.literal("category_id"), value: optionalId }),
	z.object({ id, column: z.literal("payment"), value: amountOrNull }),
	z.object({ id, column: z.literal("deposit"), value: amountOrNull }),
	z.object({ id, column: z.literal("date"), value: dateKey }),
	z.object({ id, column: z.literal("notes"), value: optionalText }),
	z.object({
		id,
		column: z.literal("status"),
		value: z.enum(["pending", "cleared"]),
	}),
]);

function toPatch(edit: z.output<typeof editSchema>): TransactionPatch {
	switch (edit.column) {
		case "payment":
			return { payment: edit.value, deposit: null };
		case "deposit":
			return { deposit: edit.value, payment: null };
		default:
			return { [edit.column]: edit.value };
	}
}

export const updateTransactionColumn = serverAction(
	editSchema,
	async (edit) => {
		await updateTransactionRecord(edit.id, toPatch(edit));
		return undefined;
	},
);

export const createTransaction = serverAction(
	z.object({
		account_id: id,
		category_id: optionalId,
		payment: amountOrNull.optional(),
		deposit: amountOrNull.optional(),
		date: dateKey,
		notes: optionalText,
	}),
	async (tx) => {
		await createTransactionRecord({
			...tx,
			payment: tx.payment ?? null,
			deposit: tx.deposit ?? null,
		});
		return undefined;
	},
);

const quickAddText = z
	.string()
	.trim()
	.min(1, "Type an amount and a category.")
	.max(2000);

const BANK_TEXT_CHARS = 5000;

const bankMessageText = z
	.string()
	.trim()
	.min(1, "Paste a bank message.")
	.max(BANK_TEXT_CHARS);

export const previewQuickAdd = serverAction(quickAddText, async (text) => ({
	success: true,
	payload: { drafts: await draftQuickAdd(text, { pickCategory }) },
}));

export const previewBankMessage = serverAction(
	bankMessageText,
	async (text) => ({
		success: true,
		payload: {
			drafts: await draftQuickAdd(text, { pickCategory, bankMessage: true }),
		},
	}),
);

export const saveQuickAdd = serverAction(
	z.object({
		entries: z
			.array(
				z.object({
					text: z.string().trim().min(1).max(BANK_TEXT_CHARS),
					categoryId: optionalId,
					accountId: optionalId,
					amount: z.number().int().positive().nullish(),
					learn: z.boolean(),
					bankMessage: z.boolean().optional(),
					bankFee: z.boolean().optional(),
					date: dateKey.optional(),
				}),
			)
			.min(1)
			.max(200),
	}),
	async ({ entries }) => ({
		success: true,
		payload: await saveQuickAddEntries(entries),
	}),
);

export const bulkDeleteTransactions = serverAction(
	z.array(id).min(1),
	async (ids) => ({
		success: true,
		payload: { undoToken: stashDeleted(await deleteTransactionRecords(ids)) },
	}),
);

export const bulkUpdateTransactionsStatus = serverAction(
	z.object({
		ids: z.array(id).min(1),
		status: z.enum(["pending", "cleared"]),
	}),
	async ({ ids, status }) => {
		await bulkUpdateTransactionStatus(ids, status);
		return undefined;
	},
);

export const bulkCategorizeTransactions = serverAction(
	z.object({
		ids: z.array(id).min(1),
		categoryId: optionalId,
	}),
	async ({ ids, categoryId }) => {
		await bulkUpdateTransactionCategory(ids, categoryId);
		return undefined;
	},
);

export const undoDeleteTransactions = serverAction(
	z.string().min(1),
	async (token) => ({
		success: true,
		payload: { restored: await restoreDeleted(token) },
	}),
);

export const createTransfer = serverAction(
	z.object({
		fromAccountId: id,
		toAccountId: id,
		amount: positiveCents,
		date: dateKey,
		notes: optionalText,
		categoryId: optionalId.optional(),
	}),
	async (input) => {
		await createTransferRecord(input);
		return undefined;
	},
);

const importSchema = z.object({
	accountId: id,
	rows: z.array(
		z.object({
			payment: z.number().optional(),
			deposit: z.number().optional(),
			date: z.string(),
			notes: z.string().optional(),
			category_id: z.string().optional(),
			category_name: z.string().optional(),
			category_group_name: z.string().optional(),
		}),
	),
});

export type { ImportRow };

export async function previewImport(
	input: z.input<typeof importSchema>,
): Promise<{ newCount: number; duplicates: number }> {
	const parsed = importSchema.safeParse(input);
	if (!parsed.success || parsed.data.rows.length === 0) {
		return { newCount: 0, duplicates: 0 };
	}
	const { newRows, duplicates } = await planImport(
		parsed.data.accountId,
		parsed.data.rows,
	);
	return { newCount: newRows.length, duplicates };
}

/** Row amounts are decimals, as the CSV file has them. */
export const bulkImportTransactions = serverAction(
	importSchema,
	async ({ accountId, rows }) => ({
		success: true,
		payload: await importCsvRows(accountId, rows),
	}),
);

export async function exportTransactions(
	filters: SearchParams,
): Promise<string | null> {
	const { accountId, categoryId, from, to, search, sort, dir } = filters;
	const { data: rows } = await getTransactions({
		accountId,
		categoryId,
		from,
		to,
		search,
		sort,
		dir,
		limit: "0",
	});
	if (rows.length === 0) return null;

	const headers = [
		"Date",
		"Account",
		"Notes",
		"Category",
		"Payment",
		"Deposit",
	];
	const csvRows = rows.map((tx) => [
		tx.date ?? "",
		tx.account_name ?? "",
		tx.notes ?? "",
		tx.category_name ?? "",
		tx.payment ? fromCents(tx.payment).toFixed(2) : "",
		tx.deposit ? fromCents(tx.deposit).toFixed(2) : "",
	]);

	return serializeCSV(headers, csvRows);
}
