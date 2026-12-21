"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { setGroupHidden } from "@/app/actions/budget/mutations";
import ConfirmDialog from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { cn } from "@/lib/tailwindcss/utils";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import { useBudgetGroupForm } from "./use-budget-group-form";
import { useDeleteGroup } from "./use-delete-group";
import { useGroupMove } from "./use-group-move";
import { useHiddenToggle } from "./use-hidden-toggle";

export default function BudgetGroupDrawer({
	group,
	onClose,
	onAddCategory,
}: {
	group: BudgetGroup;
	onClose: () => void;
	onAddCategory: (groupId: string) => void;
}) {
	useBackClose(true, onClose);
	const [moreOpen, setMoreOpen] = useState(false);
	const form = useBudgetGroupForm(group, onClose);
	const hide = useHiddenToggle(
		group.hidden ?? false,
		(hidden) => setGroupHidden({ groupId: group.id, hidden }),
		onClose,
	);
	const move = useGroupMove(group.id);
	const remove = useDeleteGroup(group.id);

	return (
		<>
			<ResponsiveSheet
				open
				onOpenChange={(open) => {
					if (!open) onClose();
				}}
				title={group.name}
				description="Rename, add categories, or hide and delete this group."
			>
				<div className="space-y-4 py-1">
					<div className="space-y-2">
						<Label htmlFor="mobile-group-name">Name</Label>
						<div className="flex gap-2">
							<Input
								id="mobile-group-name"
								value={form.name}
								onChange={(e) => form.setName(e.target.value)}
								className="h-11 min-h-11"
							/>
							<Button
								type="button"
								variant="outline"
								className="h-11 min-h-11"
								disabled={form.isPending}
								onClick={form.rename}
							>
								Rename
							</Button>
						</div>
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
							disabled={hide.isPending}
							onClick={hide.toggle}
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

					<Collapsible
						open={moreOpen}
						onOpenChange={setMoreOpen}
						className="rounded-lg border"
					>
						<CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between gap-3 px-3 text-sm font-medium">
							More
							<ChevronDown
								className={cn(
									"size-4 text-muted-foreground transition-transform",
									moreOpen && "rotate-180",
								)}
							/>
						</CollapsibleTrigger>
						<CollapsibleContent className="grid grid-cols-2 gap-2 border-t p-3">
							<Button
								type="button"
								variant="outline"
								className="h-11 min-h-11"
								disabled={!move.canMoveUp}
								onClick={() => move.move(-1)}
							>
								Move up
							</Button>
							<Button
								type="button"
								variant="outline"
								className="h-11 min-h-11"
								disabled={!move.canMoveDown}
								onClick={() => move.move(1)}
							>
								Move down
							</Button>
						</CollapsibleContent>
					</Collapsible>
				</div>
			</ResponsiveSheet>
			<ConfirmDialog
				open={remove.open}
				onOpenChange={remove.setOpen}
				title={`Delete ${group.name}?`}
				description="The group is empty, so no categories or budget amounts are lost."
				onConfirm={() => {
					remove.confirm();
					onClose();
				}}
			/>
		</>
	);
}
