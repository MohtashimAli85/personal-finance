import type { CSSProperties } from "react";
import { KEYBOARD_THRESHOLD } from "@/lib/keyboard";
import { useVisibleViewport } from "@/tauri/src/hooks/use-visible-viewport";

export const KEYBOARD_DIALOG_CLASS =
	"top-[calc((env(safe-area-inset-top)+var(--dialog-viewport-height))/2)] max-h-[calc(var(--dialog-viewport-height)-env(safe-area-inset-top)-2rem)] overflow-y-auto";

export function useKeyboardDialog() {
	const viewport = useVisibleViewport();
	return {
		keyboardOpen: viewport.bottom > KEYBOARD_THRESHOLD,
		style: {
			"--dialog-viewport-height": `${viewport.height}px`,
		} as CSSProperties,
	};
}
