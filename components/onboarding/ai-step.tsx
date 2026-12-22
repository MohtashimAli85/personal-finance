import { SparklesIcon } from "lucide-react";
import { ExternalLink } from "@/components/external-link";
import AddKeyForm from "@/components/settings/add-key-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { AiChoice } from "@/hooks/use-ai-choice";
import type { Region } from "@/lib/region";
import type { OnDeviceSetup } from "./on-device-setup";
import OnboardingStep from "./onboarding-step";

const WIFI_THRESHOLD_BYTES = 100e6;
const GROQ_KEY_URL = "https://console.groq.com/keys";
const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";
const OPTION =
	"flex flex-col gap-3 rounded-xl border p-4 has-data-checked:border-primary";

export default function AiStep({
	canStore,
	onDevice,
	choice,
	onChoice,
	region,
}: {
	canStore: boolean;
	onDevice?: OnDeviceSetup;
	choice: AiChoice;
	onChoice: (choice: AiChoice) => void;
	region: Region | null;
}) {
	const teaWord = region === "intl" ? "coffee" : "chai";
	return (
		<OnboardingStep
			icon={SparklesIcon}
			title="Let AI sort your spending"
			description={`Optional. The app already understands words like groceries, petrol and ${teaWord}. AI helps with the rest.`}
		>
			<RadioGroup
				value={choice}
				onValueChange={(value) => onChoice(value as AiChoice)}
				className="gap-3"
			>
				{onDevice && (
					<div className={OPTION}>
						<div className="flex items-center gap-3">
							<RadioGroupItem value="device" id="ai-device" />
							<Label htmlFor="ai-device" className="font-semibold">
								On this phone
							</Label>
							<Badge>Recommended</Badge>
						</div>
						<p className="text-sm text-muted-foreground">
							Free, no sign-up, works offline. One-time download (~
							{onDevice.sizeLabel}).
							{onDevice.sizeBytes > WIFI_THRESHOLD_BYTES &&
								" Use Wi-Fi for this download."}
						</p>
						{onDevice.downloading && <Progress value={onDevice.percent} />}
						{onDevice.downloaded && (
							<p className="text-sm text-positive">Downloaded</p>
						)}
						{onDevice.error && (
							<p className="text-sm text-destructive">{onDevice.error}</p>
						)}
					</div>
				)}
				<div className={OPTION}>
					<div className="flex items-center gap-3">
						<RadioGroupItem value="key" id="ai-key" />
						<Label htmlFor="ai-key" className="font-semibold">
							Use your own AI key
						</Label>
					</div>
					<p className="text-sm text-muted-foreground">
						Free key from Groq or Google Gemini (takes 2 minutes).
					</p>
					<div className="flex flex-wrap gap-x-4 gap-y-1">
						<Button variant="link" size="sm" className="h-auto p-0" asChild>
							<ExternalLink href={GROQ_KEY_URL}>
								Get a free Groq key
							</ExternalLink>
						</Button>
						<Button variant="link" size="sm" className="h-auto p-0" asChild>
							<ExternalLink href={GEMINI_KEY_URL}>
								Get a free Gemini key
							</ExternalLink>
						</Button>
					</div>
					{choice === "key" && <AddKeyForm canStore={canStore} />}
				</div>
			</RadioGroup>
		</OnboardingStep>
	);
}
