import { useState } from "react";
import { useBackPopup } from "@/hooks/use-back-popup";

export function useCurrencyCombobox(selectedLabel: string) {
	const { open, onOpenChange } = useBackPopup();
	const [query, setQuery] = useState("");
	return {
		open,
		onOpenChange: (next: boolean) => {
			onOpenChange(next);
			setQuery("");
		},
		inputValue: open ? query : selectedLabel,
		onInputValueChange: setQuery,
	};
}
