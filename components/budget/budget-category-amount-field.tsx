"use client";

import { Button } from "@/components/ui/button";
import { InputNumber } from "@/components/ui/input-number";
import { Label } from "@/components/ui/label";
import type { useBudgetCategoryDrawer } from "./use-budget-category-drawer";

export default function BudgetCategoryAmountField({
	amount,
}: {
	amount: ReturnType<typeof useBudgetCategoryDrawer>;
}) {
	return (
		<div className="space-y-2">
			<Label htmlFor="mobile-budget-amount">Budget this month</Label>
			<InputNumber
				id="mobile-budget-amount"
				value={amount.amount}
				onChange={amount.setAmount}
				className="h-12 min-h-12 text-lg font-semibold"
			/>
			<div className="grid grid-cols-2 gap-2">
				{amount.quickAmounts.map((quick) => (
					<Button
						key={quick.label}
						type="button"
						variant="outline"
						className="h-11 min-h-11"
						disabled={quick.disabled}
						onClick={quick.onSelect}
					>
						{quick.label}
					</Button>
				))}
			</div>
		</div>
	);
}
