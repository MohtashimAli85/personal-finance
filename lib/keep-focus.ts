import type { MouseEvent } from "react";
import { isKeyboardOpen } from "@/lib/keyboard";

export const keepFocus = (event: MouseEvent) => {
	const touch = window.matchMedia("(pointer: coarse)").matches;
	if (touch && !isKeyboardOpen()) return;
	event.preventDefault();
};
