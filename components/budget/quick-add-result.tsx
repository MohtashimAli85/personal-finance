import { AlertCircle, CheckCircle2 } from "lucide-react";
import type { PointerEvent } from "react";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { dayLabel } from "@/lib/date";
import { cn } from "@/lib/tailwindcss/utils";
import type { QuickAdded, QuickAddFailure } from "./use-quick-add";

export default function QuickAddResult({
	added,
	failed,
	onUndo,
	onUndoAll,
	isUndoing,
	isUndoingAll,
	className,
}: {
	added: QuickAdded[];
	failed: QuickAddFailure[];
	onUndo: (id: string) => void;
	onUndoAll: () => void;
	isUndoing: (id: string) => boolean;
	isUndoingAll: boolean;
	className?: string;
}) {
	const keepFocus = (event: PointerEvent<HTMLButtonElement>) => {
		event.preventDefault();
	};

	return (
		<output
			className={cn(
				"flex max-h-[33vh] flex-col gap-1 overflow-y-auto overscroll-contain rounded-md bg-muted/50 px-2.5 py-2 text-sm",
				className,
			)}
		>
			{added.length > 1 && (
				<div className="flex items-center justify-end">
					<Button
						type="button"
						variant="ghost"
						size="xs"
						className="max-md:h-11"
						onPointerDown={keepFocus}
						onClick={onUndoAll}
						disabled={isUndoingAll}
					>
						Undo all
					</Button>
				</div>
			)}
			{added.map((entry) => (
				<div key={entry.id} className="flex items-start gap-2">
					<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" />
					<span className="min-w-0 flex-1">
						Added <Money value={entry.amount} /> {entry.deposit ? "to" : "for"}{" "}
						{entry.category}
						<span className="block text-xs text-muted-foreground">
							{[entry.account, dayLabel(entry.date)]
								.filter(Boolean)
								.join(" · ")}
						</span>
					</span>
					<Button
						type="button"
						variant="ghost"
						size="xs"
						className="max-md:h-11 max-md:px-3"
						onPointerDown={keepFocus}
						onClick={() => onUndo(entry.id)}
						disabled={isUndoing(entry.id) || isUndoingAll}
					>
						Undo
					</Button>
				</div>
			))}
			{failed.map((entry) => (
				<div
					key={`${entry.text}-${entry.message}`}
					className="flex items-start gap-2 text-destructive"
				>
					<AlertCircle className="mt-0.5 size-4 shrink-0" />
					<span className="min-w-0 flex-1">
						<span className="block truncate">{entry.text}</span>
						<span className="block text-xs opacity-80">{entry.message}</span>
					</span>
				</div>
			))}
		</output>
	);
}
