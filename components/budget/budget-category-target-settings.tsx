"use client";

import { InputNumber } from "@/components/ui/input-number";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { useBudgetCategoryForm } from "./use-budget-category-form";
import { useCategoryCarryover } from "./use-category-carryover";

export default function BudgetCategoryTargetSettings({
	category,
	month,
	form,
}: {
	category: BudgetCategoryRow;
	month: string;
	form: ReturnType<typeof useBudgetCategoryForm>;
}) {
	const carryover = useCategoryCarryover(category.id, month);

	return (
		<div className="space-y-3">
			<div className="space-y-2">
				<Label htmlFor="mobile-budget-recurring">
					Recurring amount (monthly)
				</Label>
				<InputNumber
					id="mobile-budget-recurring"
					value={form.recurring}
					onChange={form.setRecurring}
					className="h-11 min-h-11"
				/>
			</div>
			<label
				htmlFor="mobile-budget-carryover"
				className="flex min-h-11 items-center justify-between gap-3"
			>
				<div>
					<div className="text-sm font-medium">Rollover overspending</div>
					<div className="text-xs text-muted-foreground">
						Carry negative balance into next month
					</div>
				</div>
				<Switch
					id="mobile-budget-carryover"
					checked={category.carryover}
					disabled={carryover.isPending}
					onCheckedChange={(checked) => carryover.setCarryover(checked)}
				/>
			</label>
		</div>
	);
}
