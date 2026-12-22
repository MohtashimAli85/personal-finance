import {
	CalendarCheckIcon,
	ShieldCheckIcon,
	WalletIcon,
	ZapIcon,
} from "lucide-react";
import {
	Item,
	ItemContent,
	ItemDescription,
	ItemGroup,
	ItemMedia,
	ItemTitle,
} from "@/components/ui/item";
import OnboardingStep from "./onboarding-step";

const FEATURES = [
	{
		icon: ZapIcon,
		title: "Add spending in seconds",
		description: "Type 3000 groceries and you're done.",
	},
	{
		icon: CalendarCheckIcon,
		title: "Plan every month",
		description: "Give your money a plan before you spend it.",
	},
	{
		icon: ShieldCheckIcon,
		title: "Private by default",
		description: "No sign-up, no ads. Your data is stored on your device.",
	},
];

export default function WelcomeStep() {
	return (
		<OnboardingStep
			icon={WalletIcon}
			title="Take control of your money"
			description="See where your money goes and decide where it should go next."
		>
			<ItemGroup>
				{FEATURES.map(({ icon: Icon, title, description }) => (
					<Item key={title} className="px-0">
						<ItemMedia className="size-10 rounded-xl bg-muted text-foreground">
							<Icon className="size-5" />
						</ItemMedia>
						<ItemContent>
							<ItemTitle className="text-base font-semibold">{title}</ItemTitle>
							<ItemDescription>{description}</ItemDescription>
						</ItemContent>
					</Item>
				))}
			</ItemGroup>
		</OnboardingStep>
	);
}
