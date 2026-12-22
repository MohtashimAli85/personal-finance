import { useState } from "react";

export function useDockAddAccount(closeDock: () => void) {
	const [isOpen, setIsOpen] = useState(false);
	const openAddAccount = () => {
		closeDock();
		setIsOpen(true);
	};
	return { isOpen, setIsOpen, openAddAccount };
}
