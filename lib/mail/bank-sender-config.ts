import "server-only";
import { eq } from "drizzle-orm";
import { db, type Executor } from "@/lib/db";
import { accounts, bank_sender_configs } from "@/lib/db/schema";

export interface BankSenderConfig {
	id: string;
	senderEmail: string;
	accountName: string;
	accountId: string;
	enabled: boolean;
}

function toConfig(
	row: Omit<
		typeof bank_sender_configs.$inferSelect,
		"updated_at" | "deleted_at"
	> & {
		accountName: string;
	},
): BankSenderConfig {
	return {
		id: row.id,
		senderEmail: row.sender_email,
		accountName: row.accountName,
		accountId: row.account_id ?? "",
		enabled: row.enabled,
	};
}

export async function getBankSenderConfigs(
	executor: Executor = db,
): Promise<BankSenderConfig[]> {
	return (
		await executor
			.select({
				id: bank_sender_configs.id,
				sender_email: bank_sender_configs.sender_email,
				account_name: bank_sender_configs.account_name,
				account_id: bank_sender_configs.account_id,
				enabled: bank_sender_configs.enabled,
				created_at: bank_sender_configs.created_at,
				accountName: accounts.name,
			})
			.from(bank_sender_configs)
			.leftJoin(accounts, eq(bank_sender_configs.account_id, accounts.id))
			.all()
	).map((row) =>
		toConfig({ ...row, accountName: row.accountName ?? row.account_name }),
	);
}

export async function getEnabledBankSenderConfigs(
	executor: Executor = db,
): Promise<BankSenderConfig[]> {
	return (await getBankSenderConfigs(executor)).filter(
		(config) => config.enabled,
	);
}

/** Finds an account by name or creates it (on-budget, zero balance). */
async function ensureAccountId(
	name: string,
	executor: Executor,
): Promise<string> {
	const trimmed = name.trim();
	const existing = await executor
		.select({ id: accounts.id })
		.from(accounts)
		.where(eq(accounts.name, trimmed))
		.get();
	if (existing) return existing.id;
	const id = crypto.randomUUID();
	await executor.insert(accounts).values({ id, name: trimmed }).run();
	return id;
}

export async function addBankSenderConfig(
	senderEmail: string,
	accountName: string,
	executor: Executor = db,
): Promise<BankSenderConfig> {
	const accountId = await ensureAccountId(accountName, executor);
	const row = {
		id: crypto.randomUUID(),
		sender_email: senderEmail.trim().toLowerCase(),
		account_name: accountName.trim(),
		account_id: accountId,
		enabled: true,
	};
	await executor.insert(bank_sender_configs).values(row).run();
	return toConfig({
		...row,
		created_at: null,
		accountName: accountName.trim(),
	});
}

export async function setBankSenderConfigEnabled(
	id: string,
	enabled: boolean,
	executor: Executor = db,
): Promise<void> {
	await executor
		.update(bank_sender_configs)
		.set({ enabled })
		.where(eq(bank_sender_configs.id, id))
		.run();
}

export async function removeBankSenderConfig(
	id: string,
	executor: Executor = db,
): Promise<void> {
	await executor
		.delete(bank_sender_configs)
		.where(eq(bank_sender_configs.id, id))
		.run();
}

// Matches a message's "From" header against the configured sender list -
// case-insensitive substring match, since headers look like
// `Bank Alerts <alerts@examplebank.com>` rather than a bare address.
export function matchSenderConfig(
	fromHeader: string | null,
	configs: BankSenderConfig[],
): BankSenderConfig | null {
	if (!fromHeader) return null;
	const lower = fromHeader.toLowerCase();
	return configs.find((config) => lower.includes(config.senderEmail)) ?? null;
}
