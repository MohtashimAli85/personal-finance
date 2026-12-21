import { useState } from "react";
import { DEFAULT_CURRENCY, type Region } from "@/lib/region";

export function regionPayload(currency: string): {
	region: Region;
	currency: string;
} {
	const region: Region = currency === DEFAULT_CURRENCY ? "pk" : "intl";
	return { region, currency };
}

export function useRegionChoice(initial: { currency: string | null }) {
	const [currency, setCurrency] = useState(
		initial.currency ?? DEFAULT_CURRENCY,
	);
	const payload = regionPayload(currency);
	return {
		region: payload.region,
		currency,
		setCurrency,
		ready: !!currency,
		payload,
	};
}

export type RegionChoice = ReturnType<typeof useRegionChoice>;
