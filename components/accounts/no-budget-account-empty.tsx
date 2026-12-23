"use client";

import { Plus, Wallet } from "lucide-react";
import { TONE_CLASS } from "@/components/note-tone-classes";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { useStore } from "@/context/store-context";
import { cn } from "@/lib/tailwindcss/utils";
import AddAccount from "./add-account";
import BudgetSwitchDialog from "./budget-switch-dialog";
import { useBudgetSwitch } from "./use-budget-switch";
import UseInBudgetButton from "./use-in-budget-button";

export default function NoBudgetAccountEmpty({
	className,
}: {
	className?: string;
}) {
	const accounts = useStore((state) => state.accounts);
	const budgetSwitch = useBudgetSwitch();

	return (
		<Empty className={cn("flex-none", className)}>
			<EmptyHeader>
				<EmptyMedia variant="icon" className={TONE_CLASS.blue.tile}>
					<Wallet />
				</EmptyMedia>
				<EmptyTitle>No money to plan yet</EmptyTitle>
				<EmptyDescription>
					Your accounts are set to track only. Choose one to use in your budget.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<UseInBudgetButton accounts={accounts} onPick={budgetSwitch.request} />
				<AddAccount
					trigger={
						<Button variant="outline" className="h-11 min-h-11">
							<Plus /> Add account
						</Button>
					}
				/>
			</EmptyContent>
			<BudgetSwitchDialog {...budgetSwitch.dialog} />
		</Empty>
	);
}
