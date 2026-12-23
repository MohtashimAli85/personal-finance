"use client";

import { Button } from "@/components/ui/button";
import { useStore } from "@/context/store-context";
import EntryRow from "./entry-row";
import { TEXT_BUTTON } from "./entry-styles";
import type { EntryWords } from "./entry-words";
import { paymentCount, sharedPaymentAccount } from "./quick-add-review-logic";
import SkippedNote from "./skipped-note";
import type { QuickAdd } from "./use-entry-sheet";

export default function EntryList({
	quickAdd,
	words,
	onEdit,
}: {
	quickAdd: QuickAdd;
	words: EntryWords;
	onEdit: () => void;
}) {
	const severalAccounts = useStore((state) => state.accounts.length > 1);
	const { review, isPending: saving } = quickAdd;
	const shared = sharedPaymentAccount(review.drafts, severalAccounts);

	return (
		<div className="flex flex-col gap-2">
			<div className="flex items-center justify-between gap-2">
				<p className="flex min-w-0 gap-1 text-sm text-muted-foreground">
					<span className="shrink-0">
						{paymentCount(review.drafts)} {words.found}
					</span>
					{shared && <span className="truncate">{`· ${shared.name}`}</span>}
				</p>
				<Button
					type="button"
					variant="ghost"
					className={`shrink-0 ${TEXT_BUTTON}`}
					aria-label={words.editLabel}
					disabled={saving}
					onClick={onEdit}
				>
					Edit
				</Button>
			</div>
			<SkippedNote count={review.drafts[0].skipped} />
			<ul className="divide-y divide-border">
				{review.drafts.map((draft) => (
					<EntryRow
						key={draft.key}
						draft={draft}
						severalAccounts={severalAccounts}
						sharedAccountId={shared?.id ?? null}
						saving={saving}
						autoFocus={draft.key === review.returnKey}
						onOpen={() => review.openEditor(draft.key)}
					/>
				))}
			</ul>
		</div>
	);
}
