import { useState } from "react";
import { useRegionSetting } from "./use-region-setting";

export function useCurrencyRow() {
	const { currency, changeCurrency } = useRegionSetting();
	const [open, setOpen] = useState(false);

	const choose = (code: string) => {
		changeCurrency(code);
		setOpen(false);
	};

	return { currency, open, setOpen, choose };
}
