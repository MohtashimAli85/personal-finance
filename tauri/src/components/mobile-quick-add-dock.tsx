import AddAccount from "@/components/accounts/add-account";
import NoAccountEmpty from "@/components/accounts/no-account-empty";
import QuickAddInput from "@/components/budget/quick-add-input";
import { useQuickAdd } from "@/components/budget/use-quick-add";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import { useHasAccounts } from "@/hooks/use-has-accounts";
import { useBackClose } from "../hooks/use-back-close";
import { useBankMessageRead } from "../hooks/use-bank-message-read";
import { useDockAddAccount } from "../hooks/use-dock-add-account";
import { useVisibleViewport } from "../hooks/use-visible-viewport";
import { quickAddDock, useQuickAddDock } from "../lib/quick-add-dock";

export function MobileQuickAddDock() {
	const dock = useQuickAddDock();
	const quickAdd = useQuickAdd({
		open: dock.open,
		onOpenChange: quickAddDock.setOpen,
		bankMessage: dock.bankMessage,
	});
	const viewport = useVisibleViewport();
	const hasAccounts = useHasAccounts();
	const readingShared = dock.bankMessage && dock.sharedText !== null;
	const addAccount = useDockAddAccount(() => quickAdd.setOpen(false));
	useBackClose(dock.open, () => quickAdd.setOpen(false));
	useBankMessageRead(quickAdd, hasAccounts);

	return (
		<>
			<Drawer
				open={dock.open}
				onOpenChange={quickAdd.setOpen}
				repositionInputs={false}
			>
				<DrawerContent
					className="md:hidden"
					style={{ bottom: viewport.bottom, maxHeight: viewport.height }}
				>
					<DrawerHeader className="sr-only">
						<DrawerTitle>Quick add</DrawerTitle>
						<DrawerDescription>
							{dock.bankMessage
								? "Check the bank message"
								: "Describe the transactions"}
						</DrawerDescription>
					</DrawerHeader>
					<div className="overflow-y-auto px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
						{hasAccounts ? (
							<QuickAddInput
								quickAdd={quickAdd}
								autoFocus={!readingShared}
								bankMessage={dock.bankMessage}
							/>
						) : (
							<NoAccountEmpty onAddAccount={addAccount.openAddAccount} />
						)}
					</div>
				</DrawerContent>
			</Drawer>
			<AddAccount
				trigger={null}
				open={addAccount.isOpen}
				onOpenChange={addAccount.setIsOpen}
			/>
		</>
	);
}
