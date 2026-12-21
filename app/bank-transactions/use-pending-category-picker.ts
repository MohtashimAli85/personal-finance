import { useState } from "react";
import { useStore } from "@/context/store-context";
import { useIsMobile } from "@/hooks/use-mobile";

export function usePendingCategoryPicker(value?: string, label?: string) {
	const isMobile = useIsMobile();
	const [open, setOpen] = useState(false);
	const groups = useStore((s) => s.groupedCategories);
	const name =
		groups
			?.flatMap((group) => group.categories)
			.find((category) => category.id === value)?.name ?? label;

	return { isMobile, open, setOpen, name };
}
