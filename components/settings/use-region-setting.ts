import { toast } from "sonner";
import { completeOnboarding } from "@/app/actions/settings/onboarding-mutations";
import { useStore } from "@/context/store-context";
import { regionPayload, useRegionChoice } from "@/hooks/use-region-choice";
import { useServerAction } from "@/hooks/use-server-action";

export function useRegionSetting() {
	const storedCurrency = useStore((state) => state.region.currency);
	const { currency, setCurrency } = useRegionChoice({
		currency: storedCurrency,
	});
	const { isPending, run } = useServerAction();

	const changeCurrency = (code: string) => {
		if (code === currency) return;
		setCurrency(code);
		run(
			() => completeOnboarding(regionPayload(code)),
			() => {
				toast.success(`Currency changed to ${code}`);
			},
		);
	};

	return { currency, isPending, changeCurrency };
}
