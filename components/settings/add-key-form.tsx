import FeedbackText from "@/components/feedback-text";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupInput } from "@/components/ui/input-group";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import type { AiProvider } from "@/lib/settings";
import { PROVIDERS } from "./providers";
import { useAddKey } from "./use-add-key";

export default function AddKeyForm({ canStore }: { canStore: boolean }) {
	const {
		apiKey,
		setApiKey,
		provider,
		setChosen,
		feedback,
		isPending,
		save,
		providerMenu,
	} = useAddKey();
	const disabled = !canStore || isPending;

	return (
		<div className="flex flex-col gap-2">
			<form
				className="flex flex-col gap-2 sm:flex-row"
				onSubmit={(event) => {
					event.preventDefault();
					save();
				}}
			>
				<InputGroup className="h-11 sm:flex-1 md:h-8">
					<InputGroupInput
						type="password"
						autoComplete="off"
						placeholder="Paste an API key"
						value={apiKey}
						onChange={(event) => setApiKey(event.target.value)}
						disabled={disabled}
					/>
				</InputGroup>
				<div className="flex gap-2">
					<Select
						open={providerMenu.open}
						onOpenChange={providerMenu.onOpenChange}
						value={provider ?? ""}
						onValueChange={(value) => setChosen(value as AiProvider)}
						disabled={disabled}
					>
						<SelectTrigger className="flex-1 sm:w-48 sm:flex-none">
							<SelectValue placeholder="Provider" />
						</SelectTrigger>
						<SelectContent>
							{PROVIDERS.map((option) => (
								<SelectItem key={option.id} value={option.id}>
									{option.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Button
						type="submit"
						className="h-11 min-h-11 md:h-8 md:min-h-0"
						disabled={disabled || !apiKey || !provider}
					>
						Save
					</Button>
				</div>
			</form>
			<FeedbackText feedback={feedback} />
		</div>
	);
}
