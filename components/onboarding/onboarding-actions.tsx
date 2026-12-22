import { Button } from "@/components/ui/button";
import type { AiChoice } from "@/hooks/use-ai-choice";
import type { useOnboarding } from "@/hooks/use-onboarding";
import { cn } from "@/lib/tailwindcss/utils";
import type { OnDeviceSetup } from "./on-device-setup";

type OnboardingState = ReturnType<typeof useOnboarding> & {
	choice: AiChoice;
	onDevice?: OnDeviceSetup;
};

const BUTTON = "h-11 w-full";

export default function OnboardingActions(props: OnboardingState) {
	const {
		step,
		isFirst,
		isLast,
		regionOnly,
		ready,
		isPending,
		next,
		back,
		skip,
		finish,
		addAccount,
		choice,
		onDevice,
	} = props;
	const showBack = !isFirst;
	const showSkip = step !== "how" && step !== "ai";
	const downloadOnDevice =
		choice === "device" &&
		!!onDevice &&
		!onDevice.downloaded &&
		!onDevice.downloading;
	const onAiNext = () => {
		if (downloadOnDevice) onDevice?.start();
		next();
	};
	return (
		<div className="flex shrink-0 flex-col gap-2 px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:p-0">
			{step === "welcome" && (
				<Button className={BUTTON} disabled={isPending} onClick={next}>
					Get started
				</Button>
			)}
			{step === "currency" && (
				<Button
					className={BUTTON}
					disabled={!ready || isPending}
					onClick={isLast ? finish : next}
				>
					{regionOnly ? "Save" : "Next"}
				</Button>
			)}
			{step === "ai" && (
				<>
					<Button className={BUTTON} onClick={onAiNext}>
						{downloadOnDevice ? "Download and continue" : "Next"}
					</Button>
					<Button
						className={BUTTON}
						variant="outline"
						disabled={isPending}
						onClick={next}
					>
						Not now
					</Button>
				</>
			)}
			{step === "how" && (
				<>
					<Button className={BUTTON} disabled={isPending} onClick={addAccount}>
						Add my first account
					</Button>
					<Button
						className={BUTTON}
						variant="outline"
						disabled={isPending}
						onClick={finish}
					>
						Look around first
					</Button>
				</>
			)}
			<div className={cn("grid gap-2", showBack && showSkip && "grid-cols-2")}>
				{showBack && (
					<Button
						className={BUTTON}
						variant="ghost"
						disabled={isPending}
						onClick={back}
					>
						Back
					</Button>
				)}
				{showSkip && (
					<Button
						className={BUTTON}
						variant="ghost"
						disabled={isPending}
						onClick={skip}
					>
						Skip
					</Button>
				)}
			</div>
		</div>
	);
}
