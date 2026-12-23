import AddAccount from "@/components/accounts/add-account";
import NoAccountEmpty from "@/components/accounts/no-account-empty";
import EntrySheet from "@/components/budget/entry-sheet";
import { BANK_WORDS, TYPED_WORDS } from "@/components/budget/entry-words";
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
import { useDockBankMode } from "../hooks/use-dock-bank-mode";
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
	const bankMode = useDockBankMode(dock.open, dock.bankMessage);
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
					onEscapeKeyDown={(event) => {
						if (quickAdd.review.editingIndex < 0) return;
						event.preventDefault();
						if (document.querySelector('[data-slot="combobox-content"]'))
							return;
						quickAdd.review.closeEditor();
					}}
				>
					{hasAccounts ? (
						<EntrySheet
							key={bankMode ? "bank" : "typed"}
							quickAdd={quickAdd}
							words={bankMode ? BANK_WORDS : TYPED_WORDS}
							startTyping={!bankMode || dock.sharedText === null}
						/>
					) : (
						<>
							<DrawerHeader className="sr-only">
								<DrawerTitle>Quick add</DrawerTitle>
								<DrawerDescription>Describe the transactions</DrawerDescription>
							</DrawerHeader>
							<div className="overflow-y-auto px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
								<NoAccountEmpty onAddAccount={addAccount.openAddAccount} />
							</div>
						</>
					)}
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
