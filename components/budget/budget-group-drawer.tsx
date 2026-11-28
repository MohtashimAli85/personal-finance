"use client";

import { useState } from "react";
import {
	renameBudgetGroup,
	reorderBudgetGroups,
	setGroupHidden,
} from "@/app/actions/budget/mutations";
import ConfirmDialog from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useBudgetContext } from "@/context/budget-context";
import { useServerAction } from "@/hooks/use-server-action";
import { toastOnError } from "@/lib/action-result";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import { useDeleteGroup } from "./use-delete-group";

export default function BudgetGroupDrawer({
	group,
	open,
	onOpenChange,
	onAddCategory,
}: {
	group: BudgetGroup | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onAddCategory: (groupId: string) => void;
}) {
	useBackClose(open, () => onOpenChange(false));
	const { orderedGroups, reorderGroups } = useBudgetContext();
	const [name, setName] = useState("");
	const [prevOpen, setPrevOpen] = useState(open);
	const [prevId, setPrevId] = useState(group?.id);
	const hideAction = useServerAction();
	const renameAction = useServerAction();
	const remove = useDeleteGroup(group?.id ?? "");

	if (open !== prevOpen || group?.id !== prevId) {
		setPrevOpen(open);
		setPrevId(group?.id);
		if (open && group) setName(group.name);
	}

	if (!group) return null;

	const expenseGroups = orderedGroups.filter((g) => !g.is_income);
	const index = expenseGroups.findIndex((g) => g.id === group.id);
	const canMoveUp = index > 0;
	const canMoveDown = index >= 0 && index < expenseGroups.length - 1;

	const move = (direction: -1 | 1) => {
		const next = [...expenseGroups];
		const targetIndex = index + direction;
		if (targetIndex < 0 || targetIndex >= next.length) return;
		const [moved] = next.splice(index, 1);
		next.splice(targetIndex, 0, moved);
		const ids = next.map((g) => g.id);
		reorderGroups(ids);
		void toastOnError(reorderBudgetGroups(ids));
	};

	return (
		<>
			<ResponsiveSheet
				open={open}
				onOpenChange={onOpenChange}
				title={group.name}
				description="Manage this budget group."
			>
				<div className="space-y-4 py-1">
					<div className="space-y-2">
						<Label htmlFor="mobile-group-name">Name</Label>
						<Input
							id="mobile-group-name"
							value={name}
							onChange={(e) => setName(e.target.value)}
							className="h-11 min-h-11"
						/>
						<Button
							type="button"
							variant="outline"
							className="h-11 min-h-11 w-full"
							disabled={renameAction.isPending}
							onClick={() => {
								const trimmed = name.trim();
								if (!trimmed || trimmed === group.name) return;
								renameAction.run(
									() =>
										renameBudgetGroup({
											groupId: group.id,
											name: trimmed,
										}),
									() => onOpenChange(false),
								);
							}}
						>
							Rename
						</Button>
					</div>

					<div className="grid grid-cols-2 gap-2">
						<Button
							type="button"
							variant="outline"
							className="h-11 min-h-11"
							disabled={!canMoveUp}
							onClick={() => move(-1)}
						>
							Move up
						</Button>
						<Button
							type="button"
							variant="outline"
							className="h-11 min-h-11"
							disabled={!canMoveDown}
							onClick={() => move(1)}
						>
							Move down
						</Button>
					</div>

					<Button
						type="button"
						variant="outline"
						className="h-11 min-h-11 w-full"
						onClick={() => onAddCategory(group.id)}
					>
						Add category
					</Button>

					<div className="grid grid-cols-2 gap-2">
						<Button
							type="button"
							variant="outline"
							className="h-11 min-h-11"
							disabled={hideAction.isPending}
							onClick={() =>
								hideAction.run(
									() =>
										setGroupHidden({
											groupId: group.id,
											hidden: !group.hidden,
										}),
									() => onOpenChange(false),
								)
							}
						>
							{group.hidden ? "Unhide" : "Hide"}
						</Button>
						<Button
							type="button"
							variant="destructive"
							className="h-11 min-h-11"
							disabled={!group.can_delete}
							onClick={remove.request}
						>
							Delete
						</Button>
					</div>
				</div>
			</ResponsiveSheet>
			<ConfirmDialog
				open={remove.open}
				onOpenChange={remove.setOpen}
				title={`Delete ${group.name}?`}
				description="The group is empty, so no categories or budget amounts are lost."
				onConfirm={() => {
					remove.confirm();
					onOpenChange(false);
				}}
			/>
		</>
	);
}
