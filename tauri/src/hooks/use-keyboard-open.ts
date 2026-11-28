import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
	const viewport = window.visualViewport;
	if (!viewport) return () => {};
	viewport.addEventListener("resize", onChange);
	viewport.addEventListener("scroll", onChange);
	return () => {
		viewport.removeEventListener("resize", onChange);
		viewport.removeEventListener("scroll", onChange);
	};
}

function getSnapshot() {
	const viewport = window.visualViewport;
	if (!viewport) return false;
	return window.innerHeight - viewport.height > 150;
}

function getServerSnapshot() {
	return false;
}

export function useKeyboardOpen() {
	return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
