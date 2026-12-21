import PageContainer from "@/components/page-container";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const ROWS = [0, 1, 2];

export default function BankTransactionsSkeleton() {
	return (
		<PageContainer className="max-w-4xl">
			<header className="flex flex-col gap-2">
				<Skeleton className="h-7 w-48" />
				<div className="flex gap-5">
					<Skeleton className="h-4 w-28" />
					<Skeleton className="h-4 w-36" />
				</div>
			</header>
			<Card className="gap-0 pb-0">
				<CardHeader className="gap-2 pb-3">
					<Skeleton className="h-5 w-40" />
					<Skeleton className="h-4 w-64 max-w-full" />
				</CardHeader>
				{ROWS.map((row) => (
					<div
						key={row}
						className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-4 py-3"
					>
						<Skeleton className="size-4 rounded-sm" />
						<div className="min-w-0 flex-1 space-y-2">
							<Skeleton className="h-4 w-40" />
							<Skeleton className="h-3 w-24" />
						</div>
						<Skeleton className="h-4 w-16 shrink-0" />
						<div className="flex w-full items-center gap-2 pl-7 md:w-auto md:pl-0">
							<Skeleton className="h-9 flex-1 md:w-48 md:flex-none" />
							<Skeleton className="size-8 shrink-0" />
						</div>
					</div>
				))}
			</Card>
		</PageContainer>
	);
}
