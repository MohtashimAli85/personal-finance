import { useStore } from "@/context/store-context";
import { useOpenSharedMessage } from "../hooks/use-open-shared-message";
import { useSharedMessage } from "../hooks/use-shared-message";
import { quickAddDock } from "../lib/quick-add-dock";
import { MobileQuickAddDock } from "./mobile-quick-add-dock";
import { MobileTabBar } from "./mobile-tab-bar";

export function MobileShell({
	pendingBankCount,
}: {
	pendingBankCount: number;
}) {
	const onboardingDone = useStore((state) => state.region.onboardingDone);
	useSharedMessage();
	useOpenSharedMessage(onboardingDone);

	return (
		<>
			<MobileTabBar
				onAdd={quickAddDock.openTyped}
				pendingBankCount={pendingBankCount}
			/>
			<MobileQuickAddDock />
		</>
	);
}
