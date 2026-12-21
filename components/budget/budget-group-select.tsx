"use client";

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { useBudgetContext } from "@/context/budget-context";

export default function BudgetGroupSelect({
	id,
	value,
	onValueChange,
}: {
	id: string;
	value: string;
	onValueChange: (groupId: string) => void;
}) {
	const { orderedGroups } = useBudgetContext();
	const groups = orderedGroups.filter((group) => !group.is_income);

	return (
		<Select value={value} onValueChange={onValueChange}>
			<SelectTrigger id={id} className="h-11 min-h-11 w-full">
				<SelectValue placeholder="Select a group" />
			</SelectTrigger>
			<SelectContent>
				{groups.map((group) => (
					<SelectItem key={group.id} value={group.id}>
						{group.name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
