"use client";

import { useState } from "react";
import { createBudgetGroup } from "@/app/actions/budget/mutations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useServerAction } from "@/hooks/use-server-action";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

export default function BudgetMobileAddGroup({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const [name, setName] = useState("");
	const [prevOpen, setPrevOpen] = useState(open);
	const { isPending, run } = useServerAction();
	useBackClose(open, () => onOpenChange(false));

	if (open !== prevOpen) {
		setPrevOpen(open);
		if (open) setName("");
	}

	return (
		<ResponsiveSheet
			open={open}
			onOpenChange={onOpenChange}
			title="Add group"
			description="Create a new budget group."
			footer={
				<Button
					className="h-11 min-h-11 w-full"
					disabled={isPending || !name.trim()}
					onClick={() =>
						run(
							() => createBudgetGroup(name.trim()),
							() => onOpenChange(false),
						)
					}
				>
					Add group
				</Button>
			}
		>
			<div className="space-y-2 py-1">
				<Label htmlFor="mobile-add-group-name">Group name</Label>
				<Input
					id="mobile-add-group-name"
					value={name}
					onChange={(e) => setName(e.target.value)}
					placeholder="New group name"
					className="h-11 min-h-11"
					autoFocus
				/>
			</div>
		</ResponsiveSheet>
	);
}
