import { useTransition } from "react";
import { quickAddDock } from "../lib/quick-add-dock";

export function useBankShare() {
	const [, startTransition] = useTransition();
	return {
		startTransition,
		pasteMessage: () => quickAddDock.openBankMessage(),
	};
}
