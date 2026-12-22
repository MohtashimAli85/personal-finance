import { useMobileShell } from "../hooks/use-mobile-shell";
import { MobileQuickAddDock } from "./mobile-quick-add-dock";
import { MobileTabBar } from "./mobile-tab-bar";

export function MobileShell({
	pendingBankCount,
}: {
	pendingBankCount: number;
}) {
	const shell = useMobileShell();

	return (
		<>
			<MobileTabBar
				onAdd={shell.openQuickAdd}
				pendingBankCount={pendingBankCount}
			/>
			<MobileQuickAddDock
				open={shell.quickAddOpen}
				onOpenChange={shell.setQuickAddOpen}
			/>
		</>
	);
}
