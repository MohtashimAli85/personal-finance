import { useEffect } from "react";

export function useScrollFocusedInputIntoView() {
	useEffect(() => {
		const onFocusIn = (event: FocusEvent) => {
			const target = event.target;
			if (
				!(target instanceof HTMLElement) ||
				!(
					target instanceof HTMLInputElement ||
					target instanceof HTMLTextAreaElement ||
					target.isContentEditable
				)
			) {
				return;
			}
			setTimeout(() => {
				target.scrollIntoView({ block: "nearest", inline: "nearest" });
			}, 100);
		};
		document.addEventListener("focusin", onFocusIn);
		return () => document.removeEventListener("focusin", onFocusIn);
	}, []);
}
