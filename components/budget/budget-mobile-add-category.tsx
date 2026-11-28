"use client";

import { useState } from "react";
import { createBudgetCategory } from "@/app/actions/budget/mutations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

export default function BudgetMobileAddCategory({
	groupId,
	groups,
	onOpenChange,
}: {
	groupId: string | null;
	groups: BudgetGroup[];
	onOpenChange: (open: boolean) => void;
}) {
	const open = groupId !== null;
	const [name, setName] = useState("");
	const [selectedGroupId, setSelectedGroupId] = useState(groupId ?? "");
	const [prevOpen, setPrevOpen] = useState(open);
	const [prevGroupId, setPrevGroupId] = useState(groupId);
	const { isPending, run } = useServerAction();
	useBackClose(open, () => onOpenChange(false));

	if (open !== prevOpen || groupId !== prevGroupId) {
		setPrevOpen(open);
		setPrevGroupId(groupId);
		if (open) {
			setName("");
			setSelectedGroupId(groupId ?? groups[0]?.id ?? "");
		}
	}

	return (
		<ResponsiveSheet
			open={open}
			onOpenChange={onOpenChange}
			title="Add category"
			description="Create a new category in a budget group."
			footer={
				<Button
					className="h-11 min-h-11 w-full"
					disabled={isPending || !name.trim() || !selectedGroupId}
					onClick={() =>
						run(
							() =>
								createBudgetCategory({
									groupId: selectedGroupId,
									name: name.trim(),
								}),
							() => onOpenChange(false),
						)
					}
				>
					Add category
				</Button>
			}
		>
			<div className="space-y-4 py-1">
				<div className="space-y-2">
					<Label htmlFor="mobile-add-category-group">Group</Label>
					<Select value={selectedGroupId} onValueChange={setSelectedGroupId}>
						<SelectTrigger
							id="mobile-add-category-group"
							className="h-11 min-h-11 w-full"
						>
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
				</div>
				<div className="space-y-2">
					<Label htmlFor="mobile-add-category-name">Category name</Label>
					<Input
						id="mobile-add-category-name"
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder="New category name"
						className="h-11 min-h-11"
						autoFocus
					/>
				</div>
			</div>
		</ResponsiveSheet>
	);
}
