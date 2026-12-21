import { Skeleton } from "@/components/ui/skeleton";

export function ListRowSkeleton() {
	return (
		<div className="flex items-center justify-between gap-3 py-3">
			<div className="flex min-w-0 flex-1 flex-col gap-2">
				<Skeleton className="h-4 w-40 max-w-[60%]" />
				<Skeleton className="h-3 w-24" />
			</div>
			<Skeleton className="h-4 w-16" />
		</div>
	);
}
