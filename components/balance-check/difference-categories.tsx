"use client";
import TransactionCategory from "@/components/transactions/transaction-category";
import type { BalanceRow } from "./use-balance-rows";

export default function DifferenceCategories({
	rows,
	categories,
	onChange,
}: {
	rows: BalanceRow[];
	categories: Record<string, string>;
	onChange: (accountId: string, categoryId: string) => void;
}) {
	return (
		<section className="space-y-3">
			<h3 className="text-sm font-medium">
				Pick a category for each difference
			</h3>
			{rows.map((row) => (
				<div key={row.id} className="space-y-1">
					<p className="truncate text-sm">{row.name}</p>
					<TransactionCategory
						accountId={row.id}
						value={categories[row.id] || undefined}
						onChange={(categoryId) => onChange(row.id, categoryId)}
						variant="default"
					/>
				</div>
			))}
		</section>
	);
}
