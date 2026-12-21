import QuickAddInput from "@/components/budget/quick-add-input";
import { useQuickAdd } from "@/components/budget/use-quick-add";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import { useBackClose } from "../hooks/use-back-close";
import { useVisibleViewport } from "../hooks/use-visible-viewport";

export function MobileQuickAddDock({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const quickAdd = useQuickAdd({ open, onOpenChange });
	const viewport = useVisibleViewport();
	useBackClose(open, () => quickAdd.setOpen(false));

	return (
		<Drawer
			open={open}
			onOpenChange={quickAdd.setOpen}
			repositionInputs={false}
		>
			<DrawerContent
				className="md:hidden"
				style={{ bottom: viewport.bottom, maxHeight: viewport.height }}
			>
				<DrawerHeader className="sr-only">
					<DrawerTitle>Quick add</DrawerTitle>
					<DrawerDescription>Describe the transactions</DrawerDescription>
				</DrawerHeader>
				<div className="overflow-y-auto px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
					<QuickAddInput quickAdd={quickAdd} autoFocus />
				</div>
			</DrawerContent>
		</Drawer>
	);
}
