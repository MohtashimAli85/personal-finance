import { Skeleton } from "@/components/ui/skeleton";
import { ListRowSkeleton } from "./list-row-skeleton";

const ROWS = [0, 1, 2, 3, 4, 5, 6];

export function TransactionsSkeleton() {
	return (
		<div aria-hidden className="flex flex-col gap-4">
			<div className="flex items-baseline justify-between gap-3">
				<Skeleton className="h-7 w-36" />
				<Skeleton className="h-5 w-24" />
			</div>
			<div className="flex items-center gap-2">
				<Skeleton className="h-9 flex-1" />
				<Skeleton className="size-9" />
			</div>
			<div className="flex flex-col divide-y">
				{ROWS.map((row) => (
					<ListRowSkeleton key={row} />
				))}
			</div>
		</div>
	);
}
