"use client";

import { ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/tailwindcss/utils";
import { PLAIN_BUTTON } from "./entry-styles";
import { draftName, rowFacts } from "./quick-add-review-logic";
import type { ReviewDraft } from "./use-quick-add-review";

const TONES = {
	missing: "text-primary",
	income: "text-positive",
	warning: "text-warning",
};

export default function EntryRow({
	draft,
	severalAccounts,
	sharedAccountId,
	saving,
	autoFocus,
	onOpen,
}: {
	draft: ReviewDraft;
	severalAccounts: boolean;
	sharedAccountId: string | null;
	saving: boolean;
	autoFocus: boolean;
	onOpen: () => void;
}) {
	return (
		<li>
			<Button
				type="button"
				variant="ghost"
				className={`h-auto min-h-18 w-full justify-start gap-3 rounded-none px-0 py-3 text-left whitespace-normal ${PLAIN_BUTTON}`}
				autoFocus={autoFocus}
				disabled={saving}
				onClick={onOpen}
			>
				<span className="flex min-w-0 flex-1 flex-col gap-0.5">
					<span className="line-clamp-2 text-base font-medium break-words">
						{draftName(draft)}
					</span>
					<span className="text-sm font-normal text-muted-foreground">
						{rowFacts(draft, severalAccounts, sharedAccountId).map(
							(fact, i) => (
								<Fragment key={fact.text}>
									{i > 0 && " · "}
									<span className={cn(fact.tone && TONES[fact.tone])}>
										{fact.text}
									</span>
								</Fragment>
							),
						)}
					</span>
				</span>
				{draft.amount ? (
					<span
						className={cn(
							"text-xl font-semibold tabular-nums",
							draft.income && "text-positive",
						)}
					>
						{draft.income && "+"}
						<Money value={draft.amount} />
					</span>
				) : (
					<span className="text-base text-primary">Enter an amount</span>
				)}
				<ChevronRight className="text-muted-foreground" />
			</Button>
		</li>
	);
}
