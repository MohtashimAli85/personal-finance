import { useState } from "react";
import type { Region } from "@/lib/region";

export function useRegionChoice(initial: {
	region: Region | null;
	currency: string | null;
}) {
	const [region, setRegion] = useState<Region | undefined>(
		initial.region ?? undefined,
	);
	const [currency, setCurrency] = useState<string | undefined>(
		initial.currency ?? undefined,
	);
	const ready = region === "pk" || (region === "intl" && !!currency);
	return {
		region,
		currency,
		setRegion,
		setCurrency,
		ready,
		payload: { region, currency },
	};
}

export type RegionChoice = ReturnType<typeof useRegionChoice>;
