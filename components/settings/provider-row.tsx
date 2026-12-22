import { ExternalLink as ExternalLinkIcon, Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import { ExternalLink } from "@/components/external-link";
import FeedbackText from "@/components/feedback-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Item,
	ItemActions,
	ItemContent,
	ItemDescription,
	ItemTitle,
} from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { useIsMobile } from "@/hooks/use-mobile";
import { API_KEY_ENV_VARS } from "@/lib/ai/labels";
import type { ApiKeySource } from "@/lib/settings";
import { type ProviderInfo, SOURCE_BADGE } from "./providers";
import StatusBadge from "./status-badge";
import { useProviderKey } from "./use-provider-key";

export default function ProviderRow({
	provider,
	source,
}: {
	provider: ProviderInfo;
	source: ApiKeySource;
}) {
	const isMobile = useIsMobile();
	const { feedback, isPending, test, remove } = useProviderKey(provider.id);
	const badge = SOURCE_BADGE[source];
	const hasUsableKey = source === "env" || source === "stored";
	const hasStoredKey = source === "stored" || source === "unreadable";

	return (
		<div className="flex flex-col gap-2">
			<Item className="flex-col items-stretch">
				<ItemContent>
					<ItemTitle>
						{provider.name}
						{provider.free && <Badge variant="secondary">Free</Badge>}
						<StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
					</ItemTitle>
					<ItemDescription className="line-clamp-none">
						{provider.description}
						{!isMobile && (
							<span className="block text-xs text-muted-foreground">
								{provider.model}
							</span>
						)}
						{source === "env" && (
							<>
								{" "}
								Set in{" "}
								<code className="font-mono text-foreground">
									{API_KEY_ENV_VARS[provider.id]}
								</code>
								, which overrides a key saved here.
							</>
						)}
					</ItemDescription>
				</ItemContent>
				<ItemActions>
					<Button
						variant="outline"
						size="sm"
						disabled={!hasUsableKey || isPending}
						onClick={test}
					>
						{isPending && <Spinner />}
						Test
					</Button>
					{hasStoredKey && (
						<ConfirmDialog
							title={`Remove your ${provider.name} key?`}
							description="The AI coach won't be able to use this provider until you add a key again."
							confirmLabel="Remove key"
							onConfirm={remove}
							trigger={
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label="Remove key"
									disabled={isPending}
								>
									<Trash2 />
								</Button>
							}
						/>
					)}
					{source === "none" && (
						<Button variant="link" size="sm" asChild>
							<ExternalLink href={provider.keyUrl}>
								Get a key
								<ExternalLinkIcon />
							</ExternalLink>
						</Button>
					)}
				</ItemActions>
			</Item>
			<FeedbackText feedback={feedback} />
		</div>
	);
}
