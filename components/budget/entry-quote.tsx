"use client";

import { Button } from "@/components/ui/button";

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
		<div className="flex items-center gap-2 border-l-2 pl-3">
			<blockquote className="line-clamp-2 min-w-0 flex-1 text-sm break-words whitespace-pre-line text-muted-foreground">
				{text}
			</blockquote>
			<Button
				type="button"
				variant="ghost"
				className="h-11 px-3"
				aria-label={editLabel}
				disabled={disabled}
				onClick={onEdit}
			>
				Edit
			</Button>
		</div>
	);
}
