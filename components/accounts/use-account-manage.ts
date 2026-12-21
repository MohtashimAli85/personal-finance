import { useRouter } from "next/navigation";
import { useState } from "react";

export function useAccountManage() {
	const router = useRouter();
	const [renameOpen, setRenameOpen] = useState(false);
	const [closeOpen, setCloseOpen] = useState(false);

	const onClosed = () => {
		setCloseOpen(false);
		router.push("/transactions");
	};

	return {
		renameOpen,
		setRenameOpen,
		closeOpen,
		setCloseOpen,
		onClosed,
	};
}
