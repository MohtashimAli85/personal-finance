"use client";

import { Trash2 } from "lucide-react";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import TransferCategoryField from "./transfer-category-field";
import { useDeleteTransactions } from "./use-delete-transactions";
import { useSheetPopups } from "./use-sheet-popups";
import { useTransferCategory } from "./use-transfer-category";

export default function TransactionTransferSheet({
	tx,
	onClose,
}: {
	tx: TransactionRow;
	onClose: () => void;
}) {
	const { isPending, remove } = useDeleteTransactions();
	const category = useTransferCategory(tx);
	const popups = useSheetPopups();
	return (
		<ResponsiveSheet
			open
			onOpenChange={(next) => !next && onClose()}
			title="Transfer"
			description="Moves money between your accounts. It is not counted as income or spending."
			desktopSide="bottom"
			contentClassName="md:max-h-[90svh] md:rounded-t-xl"
			bodyClassName="px-4"
			footer={
				<div className="flex w-full flex-col gap-2">
					<Button className="h-12 min-h-12 w-full" onClick={onClose}>
						Done
					</Button>
					<Button
						variant="ghost"
						className="h-10 text-destructive hover:text-destructive"
						disabled={isPending}
						onClick={() => remove([tx.id], onClose)}
					>
						<Trash2 />
						Delete transfer
					</Button>
				</div>
			}
		>
			<div className="flex flex-col gap-5">
				<Money
					value={tx.payment || tx.deposit || 0}
					className="text-3xl font-semibold tabular-nums"
				/>
				{category && (
					<TransferCategoryField
						category={category}
						open={popups.categoryOpen}
						onOpenChange={popups.setCategoryOpen}
					/>
				)}
			</div>
		</ResponsiveSheet>
	);
}
