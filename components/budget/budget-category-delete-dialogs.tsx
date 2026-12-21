"use client";

import ConfirmDialog from "@/components/confirm-dialog";
import DeleteCategoryDialog from "./delete-category-dialog";
import type { useDeleteCategory } from "./use-delete-category";

export default function BudgetCategoryDeleteDialogs({
	category,
	remove,
	onDeleted,
}: {
	category: BudgetCategoryRow;
	remove: ReturnType<typeof useDeleteCategory>;
	onDeleted: () => void;
}) {
	return (
		<>
			<DeleteCategoryDialog
				category={category}
				open={remove.open}
				onOpenChange={remove.setOpen}
				transferToId={remove.transferToId}
				onTransferToChange={remove.setTransferToId}
				onConfirm={() => {
					remove.confirmDelete();
					onDeleted();
				}}
				isPending={remove.isPending}
			/>
			<ConfirmDialog
				open={remove.confirming}
				onOpenChange={remove.setConfirming}
				title={`Delete ${category.name}?`}
				description="Nothing has been budgeted to or spent from this category, so no money moves."
				onConfirm={() => {
					remove.confirmUnused();
					onDeleted();
				}}
			/>
		</>
	);
}
