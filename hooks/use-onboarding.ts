import { useState } from "react";
import { completeOnboarding } from "@/app/actions/settings/onboarding-mutations";
import { useStore } from "@/context/store-context";
import { useRegionChoice } from "@/hooks/use-region-choice";
import { useServerAction } from "@/hooks/use-server-action";

export type OnboardingStep = "welcome" | "currency" | "ai" | "how";

type OnboardingInput = Parameters<typeof completeOnboarding>[0];

const NEW_USER_STEPS: OnboardingStep[] = ["welcome", "currency", "ai", "how"];
const EXISTING_USER_STEPS: OnboardingStep[] = ["currency"];

export function useOnboarding() {
	const accounts = useStore((state) => state.accounts);
	const { currency, onboardingDone } = useStore((state) => state.region);
	const choice = useRegionChoice({ currency });
	const { isPending, run } = useServerAction();
	const [dismissed, setDismissed] = useState(false);
	const [index, setIndex] = useState(0);
	const [addAccountOpen, setAddAccountOpen] = useState(false);
	const regionOnly = accounts.length > 0;
	const steps = regionOnly ? EXISTING_USER_STEPS : NEW_USER_STEPS;

	const complete = (input: OnboardingInput, after?: () => void) =>
		run(
			() => completeOnboarding(input),
			() => {
				setDismissed(true);
				after?.();
			},
		);

	const save = () => complete(choice.payload);

	return {
		...choice,
		open: !onboardingDone && !dismissed,
		onOpenChange: (next: boolean) => {
			if (!next) save();
		},
		step: steps[index],
		isFirst: index === 0,
		isLast: index === steps.length - 1,
		regionOnly,
		isPending,
		next: () => setIndex((current) => current + 1),
		back: () => setIndex((current) => current - 1),
		skip: save,
		finish: save,
		addAccount: () => complete(choice.payload, () => setAddAccountOpen(true)),
		addAccountOpen,
		setAddAccountOpen,
	};
}
