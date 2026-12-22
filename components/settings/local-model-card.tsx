import { Cpu } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import FeedbackText from "@/components/feedback-text";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
	Item,
	ItemActions,
	ItemContent,
	ItemDescription,
	ItemGroup,
	ItemTitle,
} from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import type { Feedback } from "@/hooks/use-action-feedback";
import { useIsMobile } from "@/hooks/use-mobile";
import StatusBadge from "./status-badge";

export type LocalModelCardModel = {
	id: string;
	name: string;
	description: string;
	sizeLabel: string;
	installed: boolean;
	downloading: boolean;
	downloaded: boolean;
	verified: boolean;
};

export type LocalModelCardProps = {
	models: LocalModelCardModel[];
	busy: boolean;
	percent: number;
	progressLabel: string;
	error: string | null;
	feedback: Feedback;
	onDownload: (id: string) => void;
	onCancel?: (id: string) => void;
	onDelete: (id: string) => void;
	description?: string;
	removeTitle?: string;
	removeDescription?: string;
};

export default function LocalModelCardView({
	models,
	busy,
	percent,
	progressLabel,
	error,
	feedback,
	onDownload,
	onCancel,
	onDelete,
	description = "No key? Download a model that picks quick add categories and reads bank emails on this computer. It is free, private and works offline, but a key gives better results. It is used only when no key is added. It doesn't run the AI coach, which needs an API key or Ollama or LM Studio.",
	removeTitle = "Remove the on-device model?",
	removeDescription = "Quick add and bank emails won't be matched by AI until you download a model again or add a key.",
}: LocalModelCardProps) {
	const isMobile = useIsMobile();
	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-base">
					<Cpu className="size-4" />
					{isMobile ? "AI on this phone" : "On-device AI"}
				</CardTitle>
				<p className="text-sm text-muted-foreground">{description}</p>
			</CardHeader>
			<CardContent className="space-y-3">
				<ItemGroup className="gap-2">
					{models.map((model) => (
						<Item key={model.id} variant="outline">
							<ItemContent>
								<ItemTitle>
									{model.name}
									{model.installed && (
										<StatusBadge tone="positive">In use</StatusBadge>
									)}
									{model.downloaded && !model.installed && (
										<StatusBadge tone="muted">Downloaded</StatusBadge>
									)}
									{model.verified && (
										<StatusBadge tone="muted">Verified</StatusBadge>
									)}
								</ItemTitle>
								<ItemDescription className="line-clamp-none">
									About {model.sizeLabel} · {model.description}
								</ItemDescription>
							</ItemContent>
							<ItemActions>
								{model.downloading && onCancel ? (
									<Button
										size="sm"
										variant="outline"
										onClick={() => onCancel(model.id)}
									>
										Cancel
									</Button>
								) : model.downloaded ? (
									<ConfirmDialog
										title={removeTitle}
										description={removeDescription}
										confirmLabel="Remove model"
										onConfirm={() => onDelete(model.id)}
										trigger={
											<Button variant="ghost" size="sm" disabled={busy}>
												Remove
											</Button>
										}
									/>
								) : (
									<Button
										size="sm"
										variant="default"
										disabled={busy}
										onClick={() => onDownload(model.id)}
									>
										Download
									</Button>
								)}
							</ItemActions>
							{model.downloading && (
								<div className="w-full space-y-1">
									<Progress value={percent} />
									<p className="text-xs text-muted-foreground">
										{progressLabel}
									</p>
								</div>
							)}
						</Item>
					))}
				</ItemGroup>

				{error && (
					<Alert variant="destructive">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}
				<FeedbackText feedback={feedback} />
			</CardContent>
		</Card>
	);
}
