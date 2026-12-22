"use client";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/tailwindcss/utils";
import AccountBalanceRows from "./account-balance-rows";
import DifferenceCategories from "./difference-categories";
import DifferenceNote from "./difference-note";
import SummaryLine from "./summary-line";
import { useBalanceCheck } from "./use-balance-check";

export default function VerifyBalanceSheet({
	pendingTotal,
	triggerClassName,
}: {
	pendingTotal: number;
	triggerClassName?: string;
}) {
	const check = useBalanceCheck(pendingTotal);

	return (
		<ResponsiveSheet
			open={check.open}
			onOpenChange={check.changeOpen}
			title="Check your balances"
			description="Type what each account really has. We'll fix the difference."
			trigger={
				<Button
					variant="link"
					className={cn(
						"h-auto min-h-11 p-0 text-xs md:min-h-0",
						triggerClassName,
					)}
				>
					Check
				</Button>
			}
			footer={
				<Button
					className="w-full"
					disabled={!check.canSave || check.isSaving}
					onClick={check.save}
				>
					{check.difference === 0 ? "Mark verified" : "Save adjustments"}
				</Button>
			}
		>
			<div className="space-y-4">
				<SummaryLine
					label="App total"
					value={check.appTotal}
					className="font-medium"
				/>
				<Separator />
				<AccountBalanceRows rows={check.rows} onChange={check.setActual} />
				<Separator />
				<div className="space-y-1">
					<DifferenceNote
						value={check.difference}
						className="text-sm font-medium"
					/>
					{pendingTotal !== 0 && check.difference !== 0 && (
						<SummaryLine
							label="After accepting pending"
							value={check.differenceWithPending}
							className="text-xs text-muted-foreground"
						/>
					)}
				</div>
				{check.changed.length > 0 && (
					<>
						<Separator />
						<DifferenceCategories
							rows={check.changed}
							categories={check.categories}
							onChange={check.setCategory}
						/>
					</>
				)}
				{check.error && (
					<p className="text-sm text-destructive">{check.error}</p>
				)}
			</div>
		</ResponsiveSheet>
	);
}
