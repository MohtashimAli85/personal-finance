import { useEffect } from "react";
import { useHasAccounts } from "@/hooks/use-has-accounts";
import { quickAddDock, useQuickAddDock } from "../lib/quick-add-dock";

export function useOpenSharedMessage(onboardingDone: boolean) {
	const { sharedText } = useQuickAddDock();
	const hasAccounts = useHasAccounts();
	// biome-ignore lint/correctness/useExhaustiveDependencies: reopen once the first account is added
	useEffect(() => {
		if (onboardingDone && sharedText) quickAddDock.openSharedMessage();
	}, [onboardingDone, sharedText, hasAccounts]);
}
