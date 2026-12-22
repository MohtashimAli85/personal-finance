"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useHasAccounts } from "@/hooks/use-has-accounts";
import { useIsMobile } from "@/hooks/use-mobile";
import { capCount } from "@/lib/helper";

export default function TransactionSourceSwitch({
	active,
	pendingCount = 0,
}: {
	active: "all" | "bank";
	pendingCount?: number;
}) {
	const isMobile = useIsMobile();
	const hasAccounts = useHasAccounts();
	if (!isMobile || !hasAccounts) return null;

	return (
		<Tabs value={active} data-tour="transactions-source">
			<TabsList className="grid h-auto! w-full grid-cols-2">
				<TabsTrigger value="all" asChild className="h-11">
					<Link href="/transactions" replace>
						All
					</Link>
				</TabsTrigger>
				<TabsTrigger value="bank" asChild className="h-11">
					<Link href="/bank-transactions" replace>
						From bank
						{pendingCount > 0 && (
							<Badge variant="destructive" className="tabular-nums">
								{capCount(pendingCount)}
							</Badge>
						)}
					</Link>
				</TabsTrigger>
			</TabsList>
		</Tabs>
	);
}
