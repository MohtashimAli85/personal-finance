import { addPluginListener, invoke } from "@tauri-apps/api/core";
import { useEffect } from "react";
import { isAndroid } from "../lib/platform";
import { quickAddDock } from "../lib/quick-add-dock";

type SharedText = { text: string | null };

const takeSharedText = () =>
	invoke<SharedText>("plugin:share|take_shared_text")
		.then(({ text }) => {
			if (text) quickAddDock.receiveShared(text);
		})
		.catch((error) =>
			console.error("Reading the shared message failed:", error),
		);

export function useSharedMessage() {
	useEffect(() => {
		if (!isAndroid()) return;
		void takeSharedText();
		const listener = addPluginListener("share", "shared", () => {
			void takeSharedText();
		}).catch((error) => {
			console.error("Listening for shared messages failed:", error);
			return undefined;
		});
		return () => {
			void listener.then((registered) => registered?.unregister());
		};
	}, []);
}
