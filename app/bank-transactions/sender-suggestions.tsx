import { Sparkles, X } from "lucide-react";
import type {
	BankSenderConfig,
	SenderSuggestion,
} from "@/app/actions/bank/sender-config";
import { Button } from "@/components/ui/button";
import {
	Item,
	ItemActions,
	ItemContent,
	ItemDescription,
	ItemGroup,
	ItemTitle,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { useSenderSuggestions } from "./use-sender-suggestions";

export default function SenderSuggestions({
	configs,
	onPick,
	disabled,
}: {
	configs: BankSenderConfig[];
	onPick: (suggestion: SenderSuggestion) => void;
	disabled: boolean;
}) {
	const { isLoading, suggestions, dismiss } = useSenderSuggestions(configs);

	if (!isLoading && suggestions.length === 0) return null;

	return (
		<div className="flex flex-col gap-2">
			<p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
				<Sparkles className="size-3.5" />
				{isLoading ? "Looking for bank senders in your Gmail…" : "Suggested"}
			</p>
			{isLoading ? (
				<Skeleton className="h-14 w-full" />
			) : (
				<ItemGroup className="gap-2">
					{suggestions.map((suggestion) => (
						<Item key={suggestion.email} variant="outline" size="sm">
							<ItemContent className="min-w-0">
								<ItemTitle className="truncate">{suggestion.email}</ItemTitle>
								<ItemDescription>
									{suggestion.count === 1
										? "1 alert-like email"
										: `${suggestion.count} alert-like emails`}
								</ItemDescription>
							</ItemContent>
							<ItemActions>
								<Button
									size="sm"
									variant="secondary"
									disabled={disabled}
									onClick={() => onPick(suggestion)}
								>
									Use
								</Button>
								<Button
									size="icon-sm"
									variant="ghost"
									aria-label={`Dismiss ${suggestion.email}`}
									onClick={() => dismiss(suggestion.email)}
								>
									<X />
								</Button>
							</ItemActions>
						</Item>
					))}
				</ItemGroup>
			)}
		</div>
	);
}
