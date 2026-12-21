import {
	Card,
	CardContent,
	CardFooter,
	CardHeader,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ListRowSkeleton } from "./list-row-skeleton";

const STAT_CARDS = [0, 1];
const RECENT_ROWS = [0, 1, 2, 3];

export function DashboardSkeleton() {
	return (
		<div aria-hidden className="flex flex-col gap-3">
			<div className="flex flex-col gap-2">
				<Skeleton className="h-6 w-32" />
				<Skeleton className="h-4 w-44" />
			</div>
			<Card className="gap-2 py-4">
				<CardHeader className="gap-2">
					<Skeleton className="h-3 w-20" />
					<Skeleton className="h-8 w-40" />
				</CardHeader>
				<CardContent>
					<Skeleton className="h-3 w-56" />
				</CardContent>
			</Card>
			<div className="grid grid-cols-2 gap-2">
				{STAT_CARDS.map((card) => (
					<Card key={card} className="gap-2 py-3">
						<CardHeader className="gap-2 px-3">
							<Skeleton className="h-3 w-20" />
							<Skeleton className="h-5 w-24" />
						</CardHeader>
						<CardFooter className="px-3">
							<Skeleton className="h-3 w-28" />
						</CardFooter>
					</Card>
				))}
			</div>
			<Card className="py-4">
				<CardHeader>
					<Skeleton className="h-4 w-28" />
				</CardHeader>
				<CardContent>
					<Skeleton className="h-40 w-full" />
				</CardContent>
			</Card>
			<Card className="gap-0 py-4">
				<CardHeader>
					<Skeleton className="h-4 w-36" />
				</CardHeader>
				<CardContent>
					{RECENT_ROWS.map((row) => (
						<ListRowSkeleton key={row} />
					))}
				</CardContent>
			</Card>
		</div>
	);
}
