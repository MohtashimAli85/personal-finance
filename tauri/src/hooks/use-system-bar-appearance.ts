import { invoke } from "@tauri-apps/api/core";
import { useTheme } from "next-themes";
import { useEffect } from "react";
import { isAndroid } from "../lib/platform";

export function useSystemBarAppearance() {
	const { resolvedTheme } = useTheme();

	useEffect(() => {
		if (!resolvedTheme || !isAndroid()) return;
		void invoke("plugin:system-bars|set_appearance", {
			light: resolvedTheme === "light",
		});
	}, [resolvedTheme]);
}
