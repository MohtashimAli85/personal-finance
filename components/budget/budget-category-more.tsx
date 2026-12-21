"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { setCategoryHidden } from "@/app/actions/budget/mutations";
import { Button } from "@/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/tailwindcss/utils";
import BudgetCategoryTargetSettings from "./budget-category-target-settings";
import BudgetMoveMoney from "./budget-move-money";
import type { useBudgetCategoryForm } from "./use-budget-category-form";
import type { useDeleteCategory } from "./use-delete-category";
import { useHiddenToggle } from "./use-hidden-toggle";

export default function BudgetCategoryMore({
	category,
	month,
	form,
	remove,
	onDone,
}: {
	category: BudgetCategoryRow;
	month: string;
	form: ReturnType<typeof useBudgetCategoryForm>;
	remove: ReturnType<typeof useDeleteCategory>;
	onDone: () => void;
}) {
	const [open, setOpen] = useState(false);
	const [moveMoneyOpen, setMoveMoneyOpen] = useState(false);
	const hide = useHiddenToggle(
		category.hidden,
		(hidden) => setCategoryHidden({ categoryId: category.id, hidden }),
		onDone,
	);

	return (
		<Collapsible
			open={open}
			onOpenChange={setOpen}
			className="rounded-lg border"
		>
			<CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 px-3 text-sm font-medium">
				More
				<ChevronDown
					className={cn(
						"size-4 text-muted-foreground transition-transform",
						open && "rotate-180",
					)}
				/>
			</CollapsibleTrigger>
			<CollapsibleContent className="space-y-4 border-t p-3">
				<div className="space-y-3">
					<Button
						type="button"
						variant="outline"
						className="h-11 min-h-11 w-full"
						onClick={() => setMoveMoneyOpen((value) => !value)}
					>
						{moveMoneyOpen ? "Hide move money" : "Move money"}
					</Button>
					{moveMoneyOpen && (
						<BudgetMoveMoney toId={category.id} month={month} onDone={onDone} />
					)}
				</div>
				<BudgetCategoryTargetSettings
					category={category}
					month={month}
					form={form}
				/>
				<div className="grid grid-cols-2 gap-2">
					<Button
						type="button"
						variant="outline"
						className="h-11 min-h-11"
						disabled={hide.isPending}
						onClick={hide.toggle}
					>
						{category.hidden ? "Unhide" : "Hide"}
					</Button>
					<Button
						type="button"
						variant="destructive"
						className="h-11 min-h-11"
						disabled={remove.isPending}
						onClick={remove.requestDelete}
					>
						Delete
					</Button>
				</div>
			</CollapsibleContent>
		</Collapsible>
	);
}
