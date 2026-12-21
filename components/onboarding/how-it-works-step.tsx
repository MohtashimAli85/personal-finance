import { ListChecksIcon } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import { REGION_EXAMPLES, type Region } from "@/lib/region";
import OnboardingStep from "./onboarding-step";

export default function HowItWorksStep({ region }: { region?: Region }) {
	const examples = REGION_EXAMPLES[region ?? "pk"];
	const steps = [
		{
			title: "Add your accounts",
			detail: `Bank, cash, ${examples.wallet}.`,
		},
		{
			title: "Plan your money",
			detail: "Food, rent, bills, savings.",
		},
		{
			title: "Log what you spend",
			detail: (
				<>
					Tap + and type <Kbd>{examples.quickAddByName}</Kbd>
				</>
			),
		},
	];
	return (
		<OnboardingStep
			icon={ListChecksIcon}
			title="How it works"
			description="Three quick steps and you're set."
		>
			<ol className="flex flex-col">
				{steps.map((step, index) => (
					<li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
						{index < steps.length - 1 && (
							<span
								aria-hidden
								className="absolute top-8 bottom-0 left-4 w-px bg-border"
							/>
						)}
						<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
							{index + 1}
						</span>
						<div className="flex flex-col gap-1 pt-1">
							<p className="font-semibold">{step.title}</p>
							<p className="text-sm text-muted-foreground">{step.detail}</p>
						</div>
					</li>
				))}
			</ol>
		</OnboardingStep>
	);
}
