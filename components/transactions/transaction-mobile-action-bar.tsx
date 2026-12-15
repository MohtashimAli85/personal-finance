"use client";

import {
	ArrowUpDown,
	Check,
	Filter,
	ListChecks,
	Plus,
	Trash2,
	Wallet,
	X,
} from "lucide-react";
import { useState } from "react";
import CategoryCombobox from "@/components/categories/category-combobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import { useTransactionSelection } from "@/context/transaction-selection-context";
import { transactionFilterCount } from "@/lib/transaction-filter-count";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import {
	useBulkCategorize,
	useBulkClear,
} from "./use-bulk-transaction-actions";
import { useDeleteSelected } from "./use-delete-selected";
import { useTransactionFilters } from "./use-transaction-filters";

export default function TransactionMobileActionBar({
	accountId,
	onAdd,
	onOpenAccountSwitcher,
	onOpenFilter,
	onOpenSort,
}: {
	accountId?: string;
	onAdd: () => void;
	onOpenAccountSwitcher: () => void;
	onOpenFilter: () => void;
	onOpenSort: () => void;
}) {
	const { selectionMode, selectedIds, exitSelectionMode } =
		useTransactionSelection();
	const { searchParams } = useTransactionFilters();
	const filterCount = transactionFilterCount(
		Object.fromEntries(searchParams.entries()),
	);

	if (selectionMode) {
		return (
			<SelectionBar count={selectedIds.size} onCancel={exitSelectionMode} />
		);
	}

	return (
		<div
			data-mobile-action-bar
			className="fixed inset-x-0 z-30 border-t bg-background/95 px-2 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden"
			style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}
		>
			<div className="grid grid-cols-4 gap-2">
				<ActionButton
					label={accountId ? "Account" : "All accounts"}
					tourId="transactions-account"
					icon={Wallet}
					onClick={onOpenAccountSwitcher}
				/>
				<ActionButton
					label="Filter"
					tourId="transactions-filter"
					icon={Filter}
					onClick={onOpenFilter}
					badge={filterCount > 0 ? String(filterCount) : undefined}
				/>
				<ActionButton label="Sort" icon={ArrowUpDown} onClick={onOpenSort} />
				<ActionButton
					label="New"
					tourId="transactions-new"
					icon={Plus}
					onClick={onAdd}
				/>
			</div>
		</div>
	);
}

function ActionButton({
	label,
	icon: Icon,
	onClick,
	badge,
	primary,
	tourId,
}: {
	label: string;
	icon: typeof Plus;
	onClick: () => void;
	badge?: string;
	primary?: boolean;
	tourId?: string;
}) {
	return (
		<Button
			data-tour={tourId}
			variant={primary ? "default" : "outline"}
			className="relative h-11 min-h-11 flex-col gap-0.5 px-1 text-[11px]"
			onClick={onClick}
		>
			<Icon className="size-4" />
			<span className="truncate">{label}</span>
			{badge && (
				<Badge className="absolute -top-1 -right-1 h-5 min-w-5 px-1 text-[10px]">
					{badge}
				</Badge>
			)}
		</Button>
	);
}

function SelectionBar({
	count,
	onCancel,
}: {
	count: number;
	onCancel: () => void;
}) {
	const { remove, isPending, needsConfirm } = useDeleteSelected();
	const clear = useBulkClear();
	const [categorizeOpen, setCategorizeOpen] = useState(false);
	useBackClose(categorizeOpen, () => setCategorizeOpen(false));

	return (
		<>
			<div
				className="fixed inset-x-0 z-30 border-t bg-background/95 px-2 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/80 md:hidden"
				style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}
			>
				<div className="mb-2 flex items-center justify-between px-1 text-sm">
					<span className="font-medium">{count} selected</span>
					<Button
						variant="ghost"
						size="sm"
						className="h-11 min-h-11"
						onClick={onCancel}
					>
						<X className="size-4" />
						Cancel
					</Button>
				</div>
				<div className="grid grid-cols-3 gap-2">
					<Button
						variant="outline"
						className="h-11 min-h-11"
						disabled={isPending || count === 0}
						onClick={() => {
							if (needsConfirm) {
								const ok = window.confirm(
									`Delete ${count} transactions? You can undo this for a few seconds afterwards.`,
								);
								if (!ok) return;
							}
							remove();
						}}
					>
						<Trash2 className="size-4" />
						Delete
					</Button>
					<Button
						variant="outline"
						className="h-11 min-h-11"
						disabled={count === 0}
						onClick={() => setCategorizeOpen(true)}
					>
						<ListChecks className="size-4" />
						Categorize
					</Button>
					<Button
						variant="outline"
						className="h-11 min-h-11"
						disabled={count === 0 || clear.isPending}
						onClick={() => clear.run()}
					>
						<Check className="size-4" />
						Clear
					</Button>
				</div>
			</div>
			<CategorizeSheet open={categorizeOpen} onOpenChange={setCategorizeOpen} />
		</>
	);
}

function CategorizeSheet({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const categorize = useBulkCategorize();
	const [categoryId, setCategoryId] = useState<string | undefined>();
	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent className="max-h-[85svh] md:hidden">
				<DrawerHeader>
					<DrawerTitle>Categorize selected</DrawerTitle>
					<DrawerDescription>
						Choose a category for the selected transactions.
					</DrawerDescription>
				</DrawerHeader>
				<div className="px-3 pb-2">
					<CategoryCombobox value={categoryId} onChange={setCategoryId} />
				</div>
				<DrawerFooter>
					<Button
						className="h-11 min-h-11"
						disabled={!categoryId || categorize.isPending}
						onClick={async () => {
							if (!categoryId) return;
							await categorize.run(categoryId);
							onOpenChange(false);
							setCategoryId(undefined);
						}}
					>
						Apply
					</Button>
					<Button
						variant="outline"
						className="h-11 min-h-11"
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
				</DrawerFooter>
			</DrawerContent>
		</Drawer>
	);
}
