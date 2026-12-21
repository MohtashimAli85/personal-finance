"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import BudgetCategoryAmountField from "./budget-category-amount-field";
import BudgetCategoryAvailable from "./budget-category-available";
import BudgetCategoryDeleteDialogs from "./budget-category-delete-dialogs";
import BudgetCategoryMore from "./budget-category-more";
import BudgetGroupSelect from "./budget-group-select";
import { useBudgetCategoryDrawer } from "./use-budget-category-drawer";
import { useBudgetCategoryForm } from "./use-budget-category-form";
import { useDeleteCategory } from "./use-delete-category";

export default function BudgetCategoryDrawer({
	category,
	month,
	onClose,
}: {
	category: BudgetCategoryRow;
	month: string;
	onClose: () => void;
}) {
	useBackClose(true, onClose);
	const amount = useBudgetCategoryDrawer(category, month);
	const form = useBudgetCategoryForm(category);
	const remove = useDeleteCategory(category);

	return (
		<>
			<ResponsiveSheet
				open
				onOpenChange={(open) => {
					if (!open) onClose();
				}}
				title={category.name}
				description="Budget, name and group for this category."
				contentClassName="md:max-w-md"
				footer={
					<Button
						className="h-11 min-h-11 w-full"
						onClick={() => form.save(() => amount.save(onClose))}
						disabled={amount.isPending}
					>
						Save
					</Button>
				}
			>
				<div className="space-y-5 py-1">
					<BudgetCategoryAmountField amount={amount} />
					<BudgetCategoryAvailable
						available={amount.available}
						coverCents={amount.coverCents}
						onCover={amount.cover}
					/>
					<div className="space-y-2">
						<Label htmlFor="mobile-budget-name">Name</Label>
						<Input
							id="mobile-budget-name"
							value={form.name}
							onChange={(e) => form.setName(e.target.value)}
							className="h-11 min-h-11"
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="mobile-budget-group">Group</Label>
						<BudgetGroupSelect
							id="mobile-budget-group"
							value={form.groupId}
							onValueChange={form.setGroupId}
						/>
					</div>
					<BudgetCategoryMore
						category={category}
						month={month}
						form={form}
						remove={remove}
						onDone={onClose}
					/>
				</div>
			</ResponsiveSheet>
			<BudgetCategoryDeleteDialogs
				category={category}
				remove={remove}
				onDeleted={onClose}
			/>
		</>
	);
}
