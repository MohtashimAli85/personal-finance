import { useState } from "react";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

export function useBackPopup() {
	const [open, setOpen] = useState(false);
	useBackClose(open, () => setOpen(false));
	return { open, onOpenChange: setOpen };
}
