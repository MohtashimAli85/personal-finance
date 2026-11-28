import { useEffect, useState } from "react";
import { useLocation } from "react-router";

const KEYBOARD_THRESHOLD = 150;

function isKeyboardOpen() {
	if (typeof window === "undefined") return false;
	const viewport = window.visualViewport;
	if (!viewport) return false;
	return window.innerHeight - viewport.height > KEYBOARD_THRESHOLD;
}

export function useKeyboardOpen() {
	const { pathname } = useLocation();
	const [open, setOpen] = useState(isKeyboardOpen);
	const [prevPathname, setPrevPathname] = useState(pathname);

	if (prevPathname !== pathname) {
		setPrevPathname(pathname);
		setOpen(isKeyboardOpen());
	}

	useEffect(() => {
		const update = () => setOpen(isKeyboardOpen());
		const onFocusOut = (event: FocusEvent) => {
			const target = event.target;
			if (
				target instanceof HTMLInputElement ||
				target instanceof HTMLTextAreaElement ||
				(target instanceof HTMLElement && target.isContentEditable)
			) {
				setTimeout(update, 50);
			}
		};
		const viewport = window.visualViewport;
		viewport?.addEventListener("resize", update);
		viewport?.addEventListener("scroll", update);
		window.addEventListener("focusout", onFocusOut);
		return () => {
			viewport?.removeEventListener("resize", update);
			viewport?.removeEventListener("scroll", update);
			window.removeEventListener("focusout", onFocusOut);
		};
	}, []);

	return open;
}
