import { getEnabledBankSenderConfigs } from "@/lib/mail/bank-sender-config";
import { smsPermission } from "@/lib/mail/sms-inbox";
import { getBankSyncAt } from "@/lib/mail/sync-state";
import { isSmsSyncRunning, queueSmsSync } from "./sms-sync-queue";
import { runSmsSync } from "./use-sms-sync";

const STALE_MS = 5 * 60 * 1000;

/** Imports new bank SMS without prompting. Resolves to the number imported, or null when it didn't run. */
export async function syncSmsInBackground(): Promise<number | null> {
	if ((await smsPermission()) !== "granted") return null;
	if ((await getEnabledBankSenderConfigs()).length === 0) return null;
	const lastSyncAt = await getBankSyncAt();
	if (lastSyncAt && Date.now() - lastSyncAt < STALE_MS) return null;
	if (isSmsSyncRunning()) return null;
	const result = await queueSmsSync(() => runSmsSync(lastSyncAt));
	if (!result.success) return null;
	return Number(result.payload?.inserted ?? 0);
}
