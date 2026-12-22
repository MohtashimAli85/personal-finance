"use client";

import { Plus, Wallet } from "lucide-react";
import { TONE_CLASS } from "@/components/note-tone-classes";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { useStarterBudget } from "./use-starter-budget";

export default function BudgetMobileEmpty({
	onAddGroup,
}: {
	onAddGroup: () => void;
}) {
	const { isPending, addSuggested } = useStarterBudget();
	return (
		<div className="flex flex-1 flex-col justify-end pb-4">
			<Empty className="border-0 px-0">
				<EmptyHeader>
					<EmptyMedia variant="icon" className={TONE_CLASS.orange.tile}>
						<Wallet />
					</EmptyMedia>
					<EmptyTitle>Start your budget</EmptyTitle>
					<EmptyDescription>
						Use suggested categories such as Bills, Groceries and Emergency
						fund, or add your own, then give each one an amount for the month.
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
			<div className="flex flex-col gap-2">
				<Button
					className="h-11 min-h-11 w-full"
					disabled={isPending}
					onClick={addSuggested}
				>
					Use suggested categories
				</Button>
				<Button
					variant="outline"
					className="h-11 min-h-11 w-full"
					onClick={onAddGroup}
				>
					<Plus className="size-4" />
					Add group
				</Button>
			</div>
		</div>
	);
}
