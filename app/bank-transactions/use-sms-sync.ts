import { useRef } from "react";
import { syncSmsTransactions } from "@/app/actions/bank/sms-sync";
import { ensureSmsAccess } from "@/lib/mail/sms-access";
import { readSmsInbox } from "@/lib/mail/sms-inbox";
import { queueSmsSync } from "./sms-sync-queue";

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_SYNC_LOOKBACK_MS = 90 * DAY_MS;
const SYNC_OVERLAP_MS = 2 * DAY_MS;

export async function runSmsSync(
	lastSyncAt: number | null,
): Promise<ActionState> {
	if (!(await ensureSmsAccess())) {
		return {
			success: false,
			message: "Allow SMS access to import bank messages.",
		};
	}
	const sinceMs = lastSyncAt
		? lastSyncAt - SYNC_OVERLAP_MS
		: Date.now() - FIRST_SYNC_LOOKBACK_MS;
	const messages = await readSmsInbox(sinceMs).catch(() => null);
	if (!messages) {
		return { success: false, message: "Couldn't read SMS on this phone." };
	}
	return syncSmsTransactions({ messages });
}

export function useSmsSync(lastSyncAt: number | null) {
	const lastSyncRef = useRef(lastSyncAt);

	return async (): Promise<ActionState> => {
		const result = await queueSmsSync(() => runSmsSync(lastSyncRef.current));
		if (result.success) lastSyncRef.current = Date.now();
		return result;
	};
}
