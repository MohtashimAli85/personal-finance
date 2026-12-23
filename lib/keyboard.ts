export const KEYBOARD_THRESHOLD = 150;

export function isKeyboardOpen() {
	if (typeof window === "undefined") return false;
	const viewport = window.visualViewport;
	if (!viewport) return false;
	return window.innerHeight - viewport.height > KEYBOARD_THRESHOLD;
}
