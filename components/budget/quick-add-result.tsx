import { CheckCircle2 } from "lucide-react";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { dayLabel } from "@/lib/date";
import type { QuickAdded } from "./use-quick-add";

export default function QuickAddResult({
	added,
	onUndo,
	isUndoing,
}: {
	added: QuickAdded;
	onUndo: () => void;
	isUndoing: boolean;
}) {
	return (
		<output className="flex items-start gap-2 rounded-md bg-muted/50 px-2.5 py-2 text-sm">
			<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-positive" />
			<span className="min-w-0 flex-1">
				Added <Money value={added.amount} /> {added.deposit ? "to" : "for"}{" "}
				{added.category}
				<span className="block text-xs text-muted-foreground">
					{[added.account, dayLabel(added.date)].filter(Boolean).join(" · ")}
				</span>
			</span>
			<Button
				type="button"
				variant="ghost"
				size="xs"
				onClick={onUndo}
				disabled={isUndoing}
			>
				Undo
			</Button>
		</output>
	);
}
