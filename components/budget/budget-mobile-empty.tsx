"use client";

import { Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";

export default function BudgetMobileEmpty({
	onAddGroup,
}: {
	onAddGroup: () => void;
}) {
	return (
		<div className="flex flex-1 flex-col justify-end pb-4">
			<Empty className="border-0 px-0">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<Wallet />
					</EmptyMedia>
					<EmptyTitle>Start your budget</EmptyTitle>
					<EmptyDescription>
						Add a group such as Bills or Everyday, then add categories and give
						each one an amount for the month.
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
			<Button className="h-11 min-h-11 w-full" onClick={onAddGroup}>
				<Plus className="size-4" />
				Add group
			</Button>
		</div>
	);
}
