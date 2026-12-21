"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputNumber } from "@/components/ui/input-number";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import BudgetGroupSelect from "./budget-group-select";
import { useMobileAddCategory } from "./use-mobile-add-category";

export default function BudgetMobileAddCategory({
	open,
	groupId,
	onOpenChange,
}: {
	open: boolean;
	groupId: string | null;
	onOpenChange: (open: boolean) => void;
}) {
	useBackClose(open, () => onOpenChange(false));
	const add = useMobileAddCategory(open, groupId);

	return (
		<ResponsiveSheet
			open={open}
			onOpenChange={onOpenChange}
			title="Add category"
			description="Name it, then optionally set this month's amount."
			footer={
				<Button
					className="h-11 min-h-11 w-full"
					disabled={!add.canSubmit}
					onClick={() => add.submit(() => onOpenChange(false))}
				>
					Add category
				</Button>
			}
		>
			<div className="space-y-4 py-1">
				<div className="space-y-2">
					<Label htmlFor="mobile-add-category-name">Name</Label>
					<Input
						id="mobile-add-category-name"
						value={add.name}
						onChange={(e) => add.setName(e.target.value)}
						placeholder="e.g. Groceries"
						className="h-11 min-h-11"
						autoFocus
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="mobile-add-category-amount">Monthly amount</Label>
					<InputNumber
						id="mobile-add-category-amount"
						value={add.amount}
						onChange={add.setAmount}
						placeholder="Optional"
						className="h-11 min-h-11"
					/>
				</div>
				<div className="flex items-center gap-1 text-sm text-muted-foreground">
					<span>In: {add.selectedGroupName}</span>
					<span aria-hidden>·</span>
					<Button
						type="button"
						variant="link"
						size="sm"
						className="h-auto p-0"
						onClick={() => add.setChangingGroup(!add.changingGroup)}
					>
						Change
					</Button>
				</div>
				{add.changingGroup && (
					<BudgetGroupSelect
						id="mobile-add-category-group"
						value={add.selectedGroupId}
						onValueChange={add.selectGroup}
					/>
				)}
			</div>
		</ResponsiveSheet>
	);
}
