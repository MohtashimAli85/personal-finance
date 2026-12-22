"use client";

import { ReceiptText, SearchX } from "lucide-react";
import NoAccountEmpty from "@/components/accounts/no-account-empty";
import { TONE_CLASS } from "@/components/note-tone-classes";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { useHasAccounts } from "@/hooks/use-has-accounts";
import { AddTransactionButton } from "./add-transaction";
import { useTransactionFilters } from "./use-transaction-filters";

export default function TransactionsEmptyState() {
	const { filtered, clearAll } = useTransactionFilters();
	const hasAccounts = useHasAccounts();

	if (filtered) {
		return (
			<Empty>
				<EmptyHeader>
					<EmptyMedia variant="icon" className={TONE_CLASS.purple.tile}>
						<SearchX />
					</EmptyMedia>
					<EmptyTitle>No matching transactions</EmptyTitle>
					<EmptyDescription>
						Try a different search, or clear the filters to see everything.
					</EmptyDescription>
				</EmptyHeader>
				<EmptyContent>
					<Button variant="outline" onClick={clearAll}>
						Clear filters
					</Button>
				</EmptyContent>
			</Empty>
		);
	}

	if (!hasAccounts) return <NoAccountEmpty />;

	return (
		<Empty>
			<EmptyHeader>
				<EmptyMedia variant="icon" className={TONE_CLASS.purple.tile}>
					<ReceiptText />
				</EmptyMedia>
				<EmptyTitle>No transactions yet</EmptyTitle>
				<EmptyDescription>
					Add one by hand, or import a CSV from your bank.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<AddTransactionButton />
			</EmptyContent>
		</Empty>
	);
}
