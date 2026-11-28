import { useState } from "react";

export function useMobileShell() {
	const [moreOpen, setMoreOpen] = useState(false);
	const [quickAddOpen, setQuickAddOpen] = useState(false);

	return {
		moreOpen,
		setMoreOpen,
		quickAddOpen,
		openQuickAdd: () => setQuickAddOpen(true),
		setQuickAddOpen,
	};
}
