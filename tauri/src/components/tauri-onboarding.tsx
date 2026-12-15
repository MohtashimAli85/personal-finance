import OnboardingFlow from "@/components/onboarding/onboarding-flow";
import { useOnboarding } from "@/hooks/use-onboarding";
import { useBackClose } from "../hooks/use-back-close";

export default function TauriOnboarding() {
	const onboarding = useOnboarding();
	useBackClose(onboarding.open, onboarding.skip);
	return <OnboardingFlow {...onboarding} />;
}
