"use client";

import { useMemo, useState } from "react";
import { transferBetweenCategories } from "@/app/actions/budget/mutations";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputNumber } from "@/components/ui/input-number";
import { Label } from "@/components/ui/label";
import { useBudgetContext } from "@/context/budget-context";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/tailwindcss/utils";

export default function BudgetMoveMoney({
	toId,
	month,
	onDone,
}: {
	toId: string;
	month: string;
	onDone: () => void;
}) {
	const { orderedGroups } = useBudgetContext();
	const [query, setQuery] = useState("");
	const [fromId, setFromId] = useState("");
	const [amount, setAmount] = useState("");
	const { isPending, run } = useServerAction();

	const sources = useMemo(() => {
		const q = query.trim().toLowerCase();
		return orderedGroups
			.filter((g) => !g.is_income)
			.flatMap((g) =>
				g.categories
					.filter((c) => c.id !== toId)
					.filter((c) => !q || c.name.toLowerCase().includes(q))
					.map((c) => ({ ...c, groupName: g.name })),
			);
	}, [orderedGroups, query, toId]);

	const canSubmit = Boolean(fromId) && Number(amount) > 0 && !isPending;

	return (
		<div className="space-y-3 rounded-lg border p-3">
			<div className="text-sm font-medium">Move money to this category</div>
			<div className="space-y-2">
				<Label htmlFor="move-money-search">From category</Label>
				<Input
					id="move-money-search"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="Search categories"
					className="h-11 min-h-11"
				/>
			</div>
			<div className="max-h-48 overflow-y-auto rounded-md border">
				{sources.length === 0 ? (
					<div className="px-3 py-3 text-sm text-muted-foreground">
						No categories found.
					</div>
				) : (
					sources.map((category) => (
						<button
							key={category.id}
							type="button"
							className={cn(
								"flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm",
								fromId === category.id ? "bg-accent" : "hover:bg-muted/50",
							)}
							onClick={() => setFromId(category.id)}
						>
							<span className="min-w-0 truncate">
								<span className="truncate">{category.name}</span>
								<span className="ml-2 text-muted-foreground">
									{category.groupName}
								</span>
							</span>
							<Money
								value={category.balance}
								className={cn(
									"shrink-0 font-medium",
									category.balance > 0 && "text-positive",
									category.balance < 0 && "text-destructive",
									category.balance === 0 && "text-muted-foreground",
								)}
							/>
						</button>
					))
				)}
			</div>
			<div className="space-y-2">
				<Label htmlFor="move-money-amount">Amount</Label>
				<InputNumber
					id="move-money-amount"
					value={amount}
					onChange={setAmount}
					className="h-11 min-h-11"
				/>
			</div>
			<Button
				className="h-11 min-h-11 w-full"
				disabled={!canSubmit}
				onClick={() => {
					run(
						() =>
							transferBetweenCategories({
								fromId,
								toId,
								month,
								amount: amount || 0,
							}),
						() => {
							setAmount("");
							setFromId("");
							setQuery("");
							onDone();
						},
					);
				}}
			>
				Move money
			</Button>
		</div>
	);
}
