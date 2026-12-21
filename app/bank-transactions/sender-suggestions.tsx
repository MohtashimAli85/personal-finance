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
import SenderSuggestionsSkeleton from "./sender-suggestions-skeleton";
import type { BankSource } from "./source-copy";
import { SOURCE_COPY } from "./source-copy";
import { useSenderSuggestions } from "./use-sender-suggestions";

export default function SenderSuggestions({
	configs,
	source,
	onPick,
	disabled,
}: {
	configs: BankSenderConfig[];
	source: BankSource;
	onPick: (suggestion: SenderSuggestion) => void;
	disabled: boolean;
}) {
	const { isLoading, suggestions, dismiss } = useSenderSuggestions(
		configs,
		source,
	);
	const copy = SOURCE_COPY[source];

	if (!isLoading && suggestions.length === 0) return null;

	return (
		<div className="flex flex-col gap-2">
			<p
				aria-live="polite"
				className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
			>
				<Sparkles
					className={isLoading ? "size-3.5 animate-pulse" : "size-3.5"}
				/>
				{isLoading ? copy.scanning : "Suggested"}
			</p>
			{isLoading ? (
				<SenderSuggestionsSkeleton />
			) : (
				<ItemGroup className="gap-2">
					{suggestions.map((suggestion) => (
						<Item key={suggestion.email} variant="outline" size="sm">
							<ItemContent className="min-w-0">
								<ItemTitle className="truncate">{suggestion.email}</ItemTitle>
								<ItemDescription>
									{suggestion.count === 1
										? `1 alert-like ${copy.unit}`
										: `${suggestion.count} alert-like ${copy.unit}s`}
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
