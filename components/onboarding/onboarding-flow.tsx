import AddAccount from "@/components/accounts/add-account";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useAiChoice } from "@/hooks/use-ai-choice";
import type { useOnboarding } from "@/hooks/use-onboarding";
import AiStep from "./ai-step";
import CurrencyStep from "./currency-step";
import HowItWorksStep from "./how-it-works-step";
import type { OnDeviceSetup } from "./on-device-setup";
import OnboardingActions from "./onboarding-actions";
import WelcomeStep from "./welcome-step";

type OnboardingState = ReturnType<typeof useOnboarding>;
type OnboardingFlowProps = OnboardingState & {
	canStore?: boolean;
	onDevice?: OnDeviceSetup;
};

const DIALOG_CLASS =
	"max-md:data-open:animate-none! max-md:inset-0 max-md:top-0 max-md:left-0 max-md:flex max-md:h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:flex-col max-md:gap-0 max-md:rounded-none max-md:p-0 max-md:ring-0 md:max-w-md";

const keepOpen = (event: Event) => event.preventDefault();

export default function OnboardingFlow(props: OnboardingFlowProps) {
	const {
		open,
		onOpenChange,
		step,
		region,
		currency,
		setCurrency,
		canStore = true,
		onDevice,
	} = props;
	const { choice, setChoice } = useAiChoice(!!onDevice);
	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent
					showCloseButton={false}
					onInteractOutside={keepOpen}
					className={DIALOG_CLASS}
				>
					<div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pt-14 md:gap-4 md:p-0">
						{step === "welcome" && <WelcomeStep />}
						{step === "currency" && (
							<CurrencyStep currency={currency} setCurrency={setCurrency} />
						)}
						{step === "ai" && (
							<AiStep
								canStore={canStore}
								onDevice={onDevice}
								choice={choice}
								onChoice={setChoice}
								region={region}
							/>
						)}
						{step === "how" && <HowItWorksStep region={region} />}
					</div>
					<OnboardingActions {...props} choice={choice} onDevice={onDevice} />
				</DialogContent>
			</Dialog>
			<AddAccount
				trigger={null}
				open={props.addAccountOpen}
				onOpenChange={props.setAddAccountOpen}
			/>
		</>
	);
}
