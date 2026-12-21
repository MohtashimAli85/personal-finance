import { Skeleton } from "@/components/ui/skeleton";

export function ChatConversationSkeleton() {
	return (
		<div aria-hidden className="flex min-h-0 flex-1 flex-col justify-end gap-3">
			<Skeleton className="h-14 w-3/4 rounded-2xl" />
			<Skeleton className="ml-auto h-9 w-1/2 rounded-2xl" />
			<Skeleton className="h-20 w-5/6 rounded-2xl" />
			<Skeleton className="h-12 w-full rounded-xl" />
		</div>
	);
}
