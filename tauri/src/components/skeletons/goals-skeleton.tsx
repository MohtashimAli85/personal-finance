import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const FIGURES = [0, 1, 2];
const GOALS = [0, 1];

export function GoalsSkeleton() {
	return (
		<div aria-hidden className="flex flex-col gap-3">
			<div className="flex flex-col gap-2">
				<Skeleton className="h-6 w-20" />
				<Skeleton className="h-4 w-56" />
			</div>
			<div className="flex flex-wrap gap-4">
				{FIGURES.map((figure) => (
					<div key={figure} className="flex flex-col gap-1">
						<Skeleton className="h-3 w-20" />
						<Skeleton className="h-5 w-16" />
					</div>
				))}
			</div>
			{GOALS.map((goal) => (
				<Card key={goal} className="gap-3 py-4">
					<CardHeader className="gap-2">
						<Skeleton className="h-5 w-40" />
						<Skeleton className="h-3 w-28" />
					</CardHeader>
					<CardContent className="flex flex-col gap-2">
						<Skeleton className="h-2 w-full" />
						<Skeleton className="h-3 w-36" />
					</CardContent>
				</Card>
			))}
		</div>
	);
}
