import { useMobileShell } from "../hooks/use-mobile-shell";
import { MobileMoreSheet } from "./mobile-more-sheet";
import { MobileQuickAddDock } from "./mobile-quick-add-dock";
import { MobileTabBar } from "./mobile-tab-bar";

export function MobileShell() {
	const shell = useMobileShell();

	return (
		<>
			<MobileTabBar
				onAdd={shell.openQuickAdd}
				onMore={() => shell.setMoreOpen(true)}
			/>
			<MobileMoreSheet open={shell.moreOpen} onOpenChange={shell.setMoreOpen} />
			<MobileQuickAddDock
				open={shell.quickAddOpen}
				onOpenChange={shell.setQuickAddOpen}
			/>
		</>
	);
}
