import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { formatCurrency } from "@/lib/helper";
import { cn } from "@/lib/tailwindcss/utils";

export default function StatCard({
	label,
	value,
	icon: Icon,
	footer,
	href,
	valueClassName,
}: {
	label: string;
	value: number | null;
	icon: LucideIcon;
	footer: React.ReactNode;
	href?: string;
	valueClassName?: string;
}) {
	const card = (
		<Card
			className={cn(
				"h-full gap-1 py-3 md:gap-2 md:py-4",
				href && "transition-colors hover:bg-muted/40",
			)}
		>
			<CardHeader>
				<CardDescription>{label}</CardDescription>
				<CardTitle
					data-money
					className={cn(
						"text-xl font-semibold tabular-nums md:text-2xl",
						valueClassName,
					)}
				>
					{value === null ? "—" : formatCurrency(value)}
				</CardTitle>
				<CardAction>
					<Icon className="hidden size-4 text-muted-foreground md:block" />
				</CardAction>
			</CardHeader>
			<CardContent className="text-xs text-muted-foreground">
				{footer}
			</CardContent>
		</Card>
	);

	return href ? (
		<Link href={href} className="block min-w-0">
			{card}
		</Link>
	) : (
		<div className="min-w-0">{card}</div>
	);
}
