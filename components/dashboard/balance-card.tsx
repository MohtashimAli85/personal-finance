import VerifyBalanceSheet from "@/components/balance-check/verify-balance-sheet";
import BanknotePattern from "@/components/dashboard/banknote-pattern";
import { formatVerifiedAt } from "@/components/dashboard/format-verified-at";
import { Money } from "@/components/money";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

export default function BalanceCard({
	netWorth,
	onBudget,
	offBudget,
	verifiedAt,
	pendingTotal,
}: {
	netWorth: number;
	onBudget: number;
	offBudget: number;
	verifiedAt: string | null;
	pendingTotal: number;
}) {
	return (
		<Card
			className="relative isolate gap-2 overflow-hidden border-0 bg-linear-to-br from-(--balance-from) to-(--balance-to) py-4 ring-0"
			data-tour="net-worth"
		>
			<BanknotePattern className="absolute inset-0 -z-10 size-full" />
			<CardHeader className="gap-1">
				<CardDescription className="text-foreground/75">
					Net worth
				</CardDescription>
				<CardTitle
					data-money
					className="font-display text-4xl leading-tight font-semibold tabular-nums"
				>
					<Money value={netWorth} />
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-1 text-xs text-foreground/75">
				{offBudget !== 0 && (
					<div>
						To spend <Money value={onBudget} /> · Track only{" "}
						<Money value={offBudget} />
					</div>
				)}
				<div className="flex items-center gap-1">
					{formatVerifiedAt(verifiedAt, netWorth)} ·{" "}
					<VerifyBalanceSheet
						pendingTotal={pendingTotal}
						triggerClassName="inline-flex min-h-11 items-center rounded-full bg-foreground/10 px-3 text-foreground no-underline hover:bg-foreground/15 hover:no-underline"
					/>
				</div>
			</CardContent>
		</Card>
	);
}
