import {
	Item,
	ItemActions,
	ItemContent,
	ItemGroup,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";

const EMAIL_WIDTHS = ["w-48", "w-40"];

export default function SenderSuggestionsSkeleton() {
	return (
		<ItemGroup className="gap-2" aria-hidden>
			{EMAIL_WIDTHS.map((width) => (
				<Item key={width} variant="outline" size="sm">
					<ItemContent className="min-w-0">
						<Skeleton className={`h-5 ${width}`} />
						<Skeleton className="h-5 w-24" />
					</ItemContent>
					<ItemActions>
						<Skeleton className="h-7 w-10 rounded-[min(var(--radius-md),12px)]" />
						<Skeleton className="size-7 rounded-[min(var(--radius-md),12px)]" />
					</ItemActions>
				</Item>
			))}
		</ItemGroup>
	);
}
