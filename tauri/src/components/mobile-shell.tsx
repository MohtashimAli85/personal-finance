import { useMobileShell } from "../hooks/use-mobile-shell";
import { MobileQuickAddDock } from "./mobile-quick-add-dock";
import { MobileTabBar } from "./mobile-tab-bar";

export function MobileShell() {
	const shell = useMobileShell();

	return (
		<>
			<MobileTabBar onAdd={shell.openQuickAdd} />
			<MobileQuickAddDock
				open={shell.quickAddOpen}
				onOpenChange={shell.setQuickAddOpen}
			/>
		</>
	);
}
