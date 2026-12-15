import RegionFields from "@/components/onboarding/region-fields";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRegionSetting } from "./use-region-setting";

export default function RegionSetting() {
	const { region, currency, setRegion, setCurrency, ready, isPending, submit } =
		useRegionSetting();
	return (
		<form className="flex flex-col gap-4" onSubmit={submit}>
			<RegionFields
				region={region}
				currency={currency}
				setRegion={setRegion}
				setCurrency={setCurrency}
			/>
			<Button type="submit" className="w-fit" disabled={!ready || isPending}>
				{isPending && <Spinner />}
				Save region
			</Button>
		</form>
	);
}
