import { useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";
import { syncBankTransactions } from "@/app/actions/bank/sync";
import { actionError } from "@/lib/action-result";
import { plural } from "@/lib/helper";
import { useAiRefine } from "./use-ai-refine";

export interface AutoSyncOptions {
	staleMs: number;
	lastSyncAt: number | null;
	enabled: boolean;
}

export function useBankSync(autoSync?: AutoSyncOptions | null) {
	const [isPending, startTransition] = useTransition();
	const { isRefining, refine } = useAiRefine();

	const sync = () => {
		startTransition(async () => {
			const result = await syncBankTransactions();
			if (!result.success) {
				toast.error(actionError(result));
				return;
			}
			const inserted = Number(result.payload?.inserted ?? 0);
			const skipped = Number(result.payload?.skipped ?? 0);
			const failedToParse = Number(result.payload?.failedToParse ?? 0);
			const summary =
				inserted > 0
					? `Imported ${plural(inserted, "new transaction")}`
					: failedToParse > 0
						? "No new transactions."
						: "You're all caught up. No new transactions.";
			const details: string[] = [];
			if (skipped > 0) details.push(`${skipped} already imported`);
			if (failedToParse > 0) {
				details.push(`${failedToParse} couldn't be read`);
			}
			toast.success(
				details.length ? `${summary} · ${details.join(" · ")}` : summary,
			);
			// Not awaited: names improve in the background without holding the button.
			void refine();
		});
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
		autoRan.current = true;
		syncRef.current();
	}, [enabled, staleMs, lastSyncAt]);

	return { isPending, isRefining, startTransition, sync };
}
