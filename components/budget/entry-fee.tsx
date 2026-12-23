"use client";

import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/tailwindcss/utils";
import DraftRemoveButton from "./draft-remove-button";
import type { ReviewDraft } from "./use-quick-add-review";

export default function EntryFee({
	draft,
	saving,
	onPick,
	onRemove,
}: {
	draft: ReviewDraft;
	saving: boolean;
	onPick: () => void;
	onRemove: () => void;
}) {
	const name = draft.notes ?? draft.text;

	return (
		<div
			className={cn(
				"flex shrink-0 items-center gap-1 rounded-lg border pr-1",
				!draft.categoryId && "border-primary",
			)}
		>
			<Button
				type="button"
				variant="ghost"
				className="h-auto min-h-14 min-w-0 flex-1 justify-between gap-3 px-3 text-left"
				disabled={saving}
				onClick={onPick}
			>
				<span className="flex min-w-0 flex-col">
					<span>{name}</span>
					<span
						className={cn(
							"truncate font-normal",
							draft.categoryId
								? "text-muted-foreground"
								: "font-medium text-primary",
						)}
					>
						{draft.categoryName ?? "Pick a category"}
						{draft.alreadyAdded && (
							<span className="text-warning"> · Already added</span>
						)}
					</span>
				</span>
				<Money value={draft.amount ?? 0} />
			</Button>
			<DraftRemoveButton name={name} disabled={saving} onClick={onRemove} />
		</div>
	);
}
