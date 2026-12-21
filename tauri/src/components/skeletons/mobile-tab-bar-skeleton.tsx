import { Skeleton } from "@/components/ui/skeleton";

const TAB_LABEL_WIDTH = "w-10";

function TabSkeleton() {
	return (
		<div className="flex flex-col items-center gap-1 py-2">
			<Skeleton className="size-5 rounded-full" />
			<Skeleton className={`h-2.5 ${TAB_LABEL_WIDTH}`} />
		</div>
	);
}

export function MobileTabBarSkeleton() {
	return (
		<div
			aria-hidden
			className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 md:hidden"
			style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
		>
			<div className="grid h-16 grid-cols-5 items-end px-2">
				<TabSkeleton />
				<TabSkeleton />
				<div className="flex items-center justify-center py-2">
					<Skeleton className="size-10 rounded-full" />
				</div>
				<TabSkeleton />
				<TabSkeleton />
			</div>
		</div>
	);
}
