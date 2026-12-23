"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { dayLabel } from "@/lib/date";
import { TEXT_BUTTON } from "./entry-styles";
import type { QuickAdd } from "./use-entry-sheet";

export default function EntryResult({ quickAdd }: { quickAdd: QuickAdd }) {
	const { added, failed, isUndoing, isUndoingAll } = quickAdd;

	return (
		<output className="flex shrink-0 flex-col">
			{added.length > 1 && (
				<Button
					type="button"
					variant="ghost"
					className={`self-end ${TEXT_BUTTON}`}
					disabled={isUndoingAll}
					onClick={quickAdd.undoAll}
				>
					Undo all
				</Button>
			)}
			<ul className="divide-y divide-border">
				{added.map((entry) => (
					<li key={entry.id} className="flex min-h-18 items-center gap-3 py-3">
						<CheckCircle2 className="size-5 shrink-0 text-positive" />
						<span className="min-w-0 flex-1">
							<span className="block text-base font-medium">
								<Money value={entry.amount} /> {entry.deposit ? "to" : "for"}{" "}
								{entry.category}
							</span>
							<span className="block text-sm text-muted-foreground">
								{[entry.account, dayLabel(entry.date)]
									.filter(Boolean)
									.join(" · ")}
							</span>
						</span>
						<Button
							type="button"
							variant="ghost"
							className={TEXT_BUTTON}
							disabled={isUndoing(entry.id) || isUndoingAll}
							onClick={() => quickAdd.undoEntry(entry.id)}
						>
							Undo
						</Button>
					</li>
				))}
				{failed.map((entry) => (
					<li
						key={`${entry.text}-${entry.message}`}
						className="flex min-h-18 items-center gap-3 py-3 text-destructive"
					>
						<AlertCircle className="size-5 shrink-0" />
						<span className="min-w-0 flex-1">
							<span className="block truncate text-base">{entry.text}</span>
							<span className="block text-sm">{entry.message}</span>
						</span>
					</li>
				))}
			</ul>
		</output>
	);
}
