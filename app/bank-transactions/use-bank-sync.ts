import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { syncBankTransactions } from "@/app/actions/bank/sync";
import { actionError } from "@/lib/action-result";
import { plural } from "@/lib/helper";
import { isSmsSyncRunning } from "./sms-sync-queue";
import type { BankSource } from "./source-copy";
import { useAiRefine } from "./use-ai-refine";
import { useSmsSync } from "./use-sms-sync";

export interface AutoSyncOptions {
	staleMs: number;
	lastSyncAt: number | null;
	enabled: boolean;
}

export function useBankSync(
	autoSync: AutoSyncOptions | null | undefined,
	source: BankSource,
) {
	const [, startTransition] = useTransition();
	const [isPending, setIsPending] = useState(false);
	const pendingRef = useRef(false);
	const { isRefining, refine } = useAiRefine();
	const runSmsSync = useSmsSync(autoSync?.lastSyncAt ?? null);

	const sync = async () => {
		if (pendingRef.current) return;
		pendingRef.current = true;
		setIsPending(true);
		try {
			const result =
				source === "sms" ? await runSmsSync() : await syncBankTransactions();
			if (!result.success) {
				toast.error(actionError(result));
				return;
			}
			const inserted = Number(result.payload?.inserted ?? 0);
			const failedToParse = Number(result.payload?.failedToParse ?? 0);
			const beforeStart = Number(result.payload?.beforeStart ?? 0);
			const alreadyRecorded = Number(result.payload?.alreadyRecorded ?? 0);
			const title =
				inserted > 0
					? `Imported ${plural(inserted, "new transaction")}`
					: "No new transactions";
			const description =
				failedToParse > 0
					? `${plural(failedToParse, "message")} couldn't be read`
					: alreadyRecorded > 0
						? `${alreadyRecorded} already in the app`
						: beforeStart > 0
							? "Older messages skipped: your starting balance covers them."
							: undefined;
			toast.success(title, { description });
			// Not awaited: names improve in the background without holding the button.
			void refine();
		} finally {
			pendingRef.current = false;
			setIsPending(false);
		}
	};

	const autoRan = useRef(false);
	const syncRef = useRef(sync);
	// oxlint-disable-next-line react-hooks/refs
	syncRef.current = sync;
	const enabled = autoSync?.enabled ?? false;
	const staleMs = autoSync?.staleMs;
	const lastSyncAt = autoSync?.lastSyncAt ?? null;
	useEffect(() => {
		if (!enabled || staleMs === undefined || autoRan.current) return;
		if (lastSyncAt && Date.now() - lastSyncAt < staleMs) return;
		if (isSmsSyncRunning()) return;
		autoRan.current = true;
		syncRef.current();
	}, [enabled, staleMs, lastSyncAt]);

	return { isPending, isRefining, startTransition, sync };
}
