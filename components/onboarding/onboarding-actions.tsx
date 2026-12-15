import { Button } from "@/components/ui/button";
import type { useOnboarding } from "@/hooks/use-onboarding";
import { cn } from "@/lib/tailwindcss/utils";

type OnboardingState = ReturnType<typeof useOnboarding>;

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
	} = props;
	const showBack = !isFirst;
	const showSkip = step !== "how";
	return (
		<div className="flex shrink-0 flex-col gap-2 px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:p-0">
			{step === "welcome" && (
				<Button className={BUTTON} disabled={isPending} onClick={next}>
					Next
				</Button>
			)}
			{step === "region" && (
				<Button
					className={BUTTON}
					disabled={!ready || isPending}
					onClick={isLast ? finish : next}
				>
					{regionOnly ? "Save" : "Next"}
				</Button>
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
