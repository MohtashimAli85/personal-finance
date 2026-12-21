import { Skeleton } from "@/components/ui/skeleton";
import { ListRowSkeleton } from "./list-row-skeleton";

const ROWS = [0, 1, 2, 3, 4, 5];

export function SettingsSkeleton() {
	return (
		<div aria-hidden className="flex flex-col gap-3">
			<Skeleton className="h-7 w-24" />
			<div className="flex flex-col divide-y">
				{ROWS.map((row) => (
					<ListRowSkeleton key={row} />
				))}
			</div>
		</div>
	);
}
