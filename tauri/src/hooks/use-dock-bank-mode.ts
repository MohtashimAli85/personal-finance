import { useState } from "react";

// Keeps the last mode while the sheet animates closed.
export function useDockBankMode(open: boolean, bankMessage: boolean) {
	const [mode, setMode] = useState(bankMessage);
	if (open && mode !== bankMessage) setMode(bankMessage);
	return mode;
}
