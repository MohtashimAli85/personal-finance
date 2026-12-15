import type { FormEvent } from "react";
import { toast } from "sonner";
import { completeOnboarding } from "@/app/actions/settings/onboarding-mutations";
import { useStore } from "@/context/store-context";
import { useRegionChoice } from "@/hooks/use-region-choice";
import { useServerAction } from "@/hooks/use-server-action";

export function useRegionSetting() {
	const { region, currency } = useStore((state) => state.region);
	const choice = useRegionChoice({ region, currency });
	const { isPending, run } = useServerAction();

	const submit = (event: FormEvent) => {
		event.preventDefault();
		run(
			() => completeOnboarding(choice.payload),
			() => {
				toast.success("Region and currency saved");
			},
		);
	};

	return { ...choice, isPending, submit };
}
