import { AlertCircle, ChevronDown } from "lucide-react";
import ConfirmDialog from "@/components/confirm-dialog";
import FeedbackText from "@/components/feedback-text";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
	LM_STUDIO_URL,
	RECOMMENDED_LOCAL_MODEL,
} from "@/lib/ai/local-defaults";
import type { LocalServerConfig } from "@/lib/ai/local-server";
import StatusBadge from "./status-badge";
import { useLocalServer } from "./use-local-server";

export default function LocalServerCard({
	initial,
}: {
	initial: LocalServerConfig | null;
}) {
	const local = useLocalServer(initial);

	return (
		<Card>
			<CardHeader>
				<div className="flex flex-wrap items-center gap-2">
					<CardTitle className="text-base">Ollama or LM Studio</CardTitle>
					<StatusBadge tone={local.saved ? "positive" : "muted"}>
						{local.saved ? "Connected" : "Not set"}
					</StatusBadge>
				</div>
				<CardDescription>
					Run the AI coach on this computer. Private and free, but slower and
					less accurate than an API key.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-1.5">
					<Label htmlFor="local-server-address">Address</Label>
					<InputGroup>
						<InputGroupInput
							id="local-server-address"
							value={local.address}
							onChange={(event) => local.changeAddress(event.target.value)}
							disabled={local.isPending}
						/>
						<InputGroupAddon align="inline-end">
							<InputGroupButton onClick={local.find} disabled={local.isPending}>
								{local.isPending && <Spinner />}
								Find models
							</InputGroupButton>
						</InputGroupAddon>
					</InputGroup>
				</div>
				<div className="space-y-1.5">
					<Label>Model</Label>
					<Select
						value={local.model}
						onValueChange={local.setModel}
						disabled={local.options.length === 0}
					>
						<SelectTrigger className="w-full" aria-label="Model">
							<SelectValue placeholder="Find models first" />
						</SelectTrigger>
						<SelectContent>
							{local.options.map((name) => (
								<SelectItem key={name} value={name}>
									{name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
				{local.smallModel && (
					<Alert className="border-warning/40 text-warning">
						<AlertCircle />
						<AlertDescription>
							{local.model} is a small model, and small models often get answers
							wrong.
						</AlertDescription>
					</Alert>
				)}
				<Collapsible>
					<CollapsibleTrigger asChild>
						<Button
							variant="ghost"
							size="sm"
							className="-ml-2 text-muted-foreground"
						>
							Setup tips
							<ChevronDown />
						</Button>
					</CollapsibleTrigger>
					<CollapsibleContent className="space-y-1.5 pt-2 text-xs text-muted-foreground">
						<p>Recommended: {RECOMMENDED_LOCAL_MODEL}.</p>
						<p>
							In Ollama&apos;s settings, set the context length to 16384 or the
							coach may lose its instructions.
						</p>
						<p>LM Studio&apos;s default address is {LM_STUDIO_URL}.</p>
					</CollapsibleContent>
				</Collapsible>
				{local.testing && (
					<p className="text-xs text-muted-foreground">
						The first reply can take a minute or more while the model loads.
					</p>
				)}
				<FeedbackText feedback={local.feedback} />
			</CardContent>
			<CardFooter className="justify-between gap-2">
				{local.saved && (
					<ConfirmDialog
						title="Remove Ollama or LM Studio?"
						description="The AI coach won't use this computer's model until you set it up again."
						confirmLabel="Remove"
						onConfirm={local.remove}
						trigger={
							<Button
								variant="ghost"
								size="sm"
								className="text-destructive hover:text-destructive"
								disabled={local.isPending}
							>
								Remove
							</Button>
						}
					/>
				)}
				<div className="ml-auto flex gap-2">
					<Button
						variant="outline"
						size="sm"
						onClick={local.test}
						disabled={!local.model || local.isPending}
					>
						{local.testing && <Spinner />}
						Test connection
					</Button>
					<Button
						size="sm"
						onClick={local.save}
						disabled={!local.model || local.isPending}
					>
						Save
					</Button>
				</div>
			</CardFooter>
		</Card>
	);
}
