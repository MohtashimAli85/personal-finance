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

export function MobileQuickAddDock({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const quickAdd = useQuickAdd({ open, onOpenChange });
	useBackClose(open, () => onOpenChange(false));

	return (
		<Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
			<DrawerContent className="md:hidden">
				<DrawerHeader className="sr-only">
					<DrawerTitle>Quick add</DrawerTitle>
					<DrawerDescription>Describe the transaction</DrawerDescription>
				</DrawerHeader>
				<div className="px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
					<QuickAddInput quickAdd={quickAdd} autoFocus />
				</div>
			</DrawerContent>
		</Drawer>
	);
}
