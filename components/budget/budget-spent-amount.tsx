import { Money } from "@/components/money";
import { cn } from "@/lib/tailwindcss/utils";

export default function BudgetSpentAmount({
	amount,
	className,
}: {
	amount: number;
	className?: string;
}) {
	return (
		<span className={cn("text-muted-foreground", className)}>
			<Money value={amount} /> spent
		</span>
	);
}
