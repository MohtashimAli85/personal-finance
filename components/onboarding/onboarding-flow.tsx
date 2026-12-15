import AddAccount from "@/components/accounts/add-account";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { useOnboarding } from "@/hooks/use-onboarding";
import HowItWorksStep from "./how-it-works-step";
import OnboardingActions from "./onboarding-actions";
import RegionStep from "./region-step";
import WelcomeStep from "./welcome-step";

type OnboardingState = ReturnType<typeof useOnboarding>;

const DIALOG_CLASS =
	"max-md:inset-0 max-md:top-0 max-md:left-0 max-md:flex max-md:h-dvh max-md:w-full max-md:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:flex-col max-md:gap-0 max-md:rounded-none max-md:p-0 max-md:ring-0 md:max-w-md";

const keepOpen = (event: Event) => event.preventDefault();

export default function OnboardingFlow(props: OnboardingState) {
	const { open, onOpenChange, step, region, currency, setRegion, setCurrency } =
		props;
	return (
		<>
			<Dialog open={open} onOpenChange={onOpenChange}>
				<DialogContent
					showCloseButton={false}
					onInteractOutside={keepOpen}
					className={DIALOG_CLASS}
				>
					<div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pt-10 md:gap-4 md:p-0">
						{step === "welcome" && <WelcomeStep />}
						{step === "region" && (
							<RegionStep
								region={region}
								currency={currency}
								setRegion={setRegion}
								setCurrency={setCurrency}
							/>
						)}
						{step === "how" && <HowItWorksStep region={region} />}
					</div>
					<OnboardingActions {...props} />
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
