"use client";

import { Button } from "@/components/ui/button";
import { TEXT_BUTTON } from "./entry-styles";

export default function EntryQuote({
	text,
	editLabel,
	disabled,
	onEdit,
}: {
	text: string;
	editLabel: string;
	disabled: boolean;
	onEdit: () => void;
}) {
	return (
		<div className="flex items-center gap-4">
			<blockquote className="line-clamp-2 min-w-0 flex-1 text-sm break-words whitespace-pre-line text-muted-foreground">
				{text}
			</blockquote>
			<Button
				type="button"
				variant="ghost"
				className={TEXT_BUTTON}
				aria-label={editLabel}
				disabled={disabled}
				onClick={onEdit}
			>
				Edit
			</Button>
		</div>
	);
}
