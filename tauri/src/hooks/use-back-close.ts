import { useEffect, useId, useRef } from "react";
import { registerBackClose } from "../lib/back-stack";

type BackCloseOptions = { skipHistoryPop?: boolean | (() => boolean) };

export function useBackClose(
	open: boolean,
	onClose: () => void,
	options?: BackCloseOptions,
) {
	const id = useId();
	const onCloseRef = useRef(onClose);
	const optionsRef = useRef<BackCloseOptions>(options);

	useEffect(() => {
		onCloseRef.current = onClose;
		optionsRef.current = options;
	}, [onClose, options]);

	useEffect(() => {
		if (!open) return;
		return registerBackClose(id, () => onCloseRef.current(), {
			skipHistoryPop: () => {
				const value = optionsRef.current?.skipHistoryPop;
				return typeof value === "function" ? value() : (value ?? false);
			},
		});
	}, [id, open]);
}
