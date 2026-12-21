import { useBackClose } from "../hooks/use-back-close";

export function OnboardingBackClose({
	open,
	onBack,
}: {
	open: boolean;
	onBack: () => void;
}) {
	useBackClose(open, onBack);
	return null;
}
