import { useState } from "react";

export function useMobileShell() {
	const [quickAddOpen, setQuickAddOpen] = useState(false);

	return {
		quickAddOpen,
		openQuickAdd: () => setQuickAddOpen(true),
		setQuickAddOpen,
	};
}
