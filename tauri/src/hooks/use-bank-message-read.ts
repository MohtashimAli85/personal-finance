import { useEffect } from "react";
import type { useQuickAdd } from "@/components/budget/use-quick-add";
import { quickAddDock, useQuickAddDock } from "../lib/quick-add-dock";

type QuickAdd = ReturnType<typeof useQuickAdd>;

export function useBankMessageRead(quickAdd: QuickAdd, hasAccounts: boolean) {
	const { open, bankMessage, sharedText } = useQuickAddDock();
	useEffect(() => {
		if (!open || !bankMessage || !sharedText || !hasAccounts) return;
		quickAddDock.consumeShared();
		const alreadyShown =
			quickAdd.text === sharedText && quickAdd.review.drafts.length > 0;
		if (!alreadyShown) quickAdd.readBankMessage(sharedText);
	}, [quickAdd, open, bankMessage, sharedText, hasAccounts]);
}
