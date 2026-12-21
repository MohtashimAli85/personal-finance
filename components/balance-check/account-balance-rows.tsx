"use client";
import { InputNumber } from "@/components/ui/input-number";
import DifferenceNote from "./difference-note";
import type { BalanceRow } from "./use-balance-rows";

export default function AccountBalanceRows({
	rows,
	onChange,
}: {
	rows: BalanceRow[];
	onChange: (accountId: string, actual: string) => void;
}) {
	return (
		<section className="space-y-3">
			<h3 className="text-sm font-medium">What each account really has</h3>
			{rows.map((row) => (
				<div key={row.id} className="flex items-center gap-2">
					<div className="min-w-0 flex-1">
						<p className="truncate text-sm">{row.name}</p>
						{row.difference !== 0 && <DifferenceNote value={row.difference} />}
					</div>
					<InputNumber
						aria-label={row.name}
						className="w-32"
						placeholder="0"
						value={row.actual}
						onChange={(actual) => onChange(row.id, actual)}
					/>
				</div>
			))}
		</section>
	);
}
