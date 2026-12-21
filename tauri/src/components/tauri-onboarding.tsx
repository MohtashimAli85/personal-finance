import OnboardingFlow from "@/components/onboarding/onboarding-flow";
import { useOnboarding } from "@/hooks/use-onboarding";
import { canStoreSecrets } from "@/lib/secret-store";
import { useOnDeviceSetup } from "../hooks/use-on-device-setup";
import { OnboardingBackClose } from "./onboarding-back-close";

export default function TauriOnboarding() {
	const onboarding = useOnboarding();
	const onDevice = useOnDeviceSetup();
	const onBack = onboarding.isFirst ? onboarding.skip : onboarding.back;
	return (
		<>
			<OnboardingBackClose
				key={onboarding.step}
				open={onboarding.open}
				onBack={onBack}
			/>
			<OnboardingFlow
				{...onboarding}
				canStore={canStoreSecrets()}
				onDevice={onDevice}
			/>
		</>
	);
}
