"use client";

import { useState } from "react";
import { Money } from "@/components/money";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/tailwindcss/utils";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import HoldForNextMonth from "./hold-for-next-month";
import ToBudgetBreakdown from "./to-budget-breakdown";

export default function BudgetMobileToBudget({ view }: { view: BudgetView }) {
	const [open, setOpen] = useState(false);
	useBackClose(open, () => setOpen(false));
	const over = view.toBudget < 0;

	return (
		<>
			<button
				type="button"
				onClick={() => setOpen(true)}
				data-tour="left-to-plan-banner"
				className={cn(
					"flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left",
					over && "border-destructive/40 bg-destructive/10",
					view.toBudget > 0 && "border-positive/40 bg-positive/10",
				)}
			>
				<span className="text-sm text-muted-foreground">
					{over ? "Planned too much" : "Left to plan"}
				</span>
				<Money
					value={view.toBudget}
					className={cn(
						"text-lg font-semibold",
						over ? "text-destructive" : view.toBudget > 0 && "text-positive",
					)}
				/>
			</button>
			<ResponsiveSheet
				open={open}
				onOpenChange={setOpen}
				title={over ? "Planned too much" : "Left to plan"}
				description="Money you haven't given a job yet this month."
			>
				<div className="space-y-4 py-2">
					<div className="flex items-baseline justify-between gap-3">
						<span className="text-sm text-muted-foreground">
							{over ? "Planned too much" : "Left to plan"}
						</span>
						<Money
							value={view.toBudget}
							className={cn(
								"text-xl font-semibold",
								over
									? "text-destructive"
									: view.toBudget > 0 && "text-positive",
							)}
						/>
					</div>
					<ToBudgetBreakdown view={view} />
					{(view.toBudget > 0 || view.buffered > 0) && (
						<>
							<Separator />
							<HoldForNextMonth view={view} onDone={() => setOpen(false)} />
						</>
					)}
				</div>
			</ResponsiveSheet>
		</>
	);
}
