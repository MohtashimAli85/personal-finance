import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ListRowSkeleton } from "./list-row-skeleton";

const GROUPS = [0, 1, 2];
const CATEGORY_ROWS = [0, 1, 2];

export function BudgetSkeleton() {
	return (
		<div aria-hidden className="flex flex-col gap-3">
			<Skeleton className="h-7 w-24" />
			<Card className="gap-2 py-4">
				<CardHeader className="gap-2">
					<Skeleton className="h-3 w-24" />
					<Skeleton className="h-7 w-36" />
				</CardHeader>
				<CardContent>
					<Skeleton className="h-3 w-48" />
				</CardContent>
			</Card>
			{GROUPS.map((group) => (
				<Card key={group} className="gap-0 py-3">
					<CardHeader className="px-4">
						<Skeleton className="h-4 w-32" />
					</CardHeader>
					<CardContent className="px-4">
						{CATEGORY_ROWS.map((row) => (
							<ListRowSkeleton key={row} />
						))}
					</CardContent>
				</Card>
			))}
		</div>
	);
}
