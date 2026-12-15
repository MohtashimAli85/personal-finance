"use client";

import { useOnboarding } from "@/hooks/use-onboarding";
import OnboardingFlow from "./onboarding-flow";

export default function Onboarding() {
	const onboarding = useOnboarding();
	return <OnboardingFlow {...onboarding} />;
}
