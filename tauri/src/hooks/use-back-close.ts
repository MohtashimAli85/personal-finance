import { useEffect, useId, useRef } from "react";
import { registerBackClose } from "../lib/back-stack";

export function useBackClose(open: boolean, onClose: () => void) {
	const id = useId();
	const onCloseRef = useRef(onClose);

	useEffect(() => {
		onCloseRef.current = onClose;
	}, [onClose]);

	useEffect(() => {
		if (!open) return;
		return registerBackClose(id, () => onCloseRef.current());
	}, [id, open]);
}
