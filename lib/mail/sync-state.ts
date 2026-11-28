import { eq } from "drizzle-orm";
import { db, type Executor } from "@/lib/db";
import { gmail_sync_state } from "@/lib/db/schema";

const SYNC_ID = "bank-sync";

export async function recordBankSyncAt(
	epochMs: number,
	executor: Executor = db,
): Promise<void> {
	const value = String(epochMs);
	await executor
		.insert(gmail_sync_state)
		.values({ id: SYNC_ID, history_id: value })
		.onConflictDoUpdate({
			target: gmail_sync_state.id,
			set: { history_id: value, updated_at: new Date().toISOString() },
		})
		.run();
}

export async function getBankSyncAt(
	executor: Executor = db,
): Promise<number | null> {
	const row = await executor
		.select({ history_id: gmail_sync_state.history_id })
		.from(gmail_sync_state)
		.where(eq(gmail_sync_state.id, SYNC_ID))
		.get();
	const value = Number(row?.history_id);
	return Number.isFinite(value) && value > 0 ? value : null;
}
