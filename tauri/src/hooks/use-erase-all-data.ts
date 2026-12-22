import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { toast } from "sonner";
import { clearMailCredentials } from "@/lib/mail/credentials";
import { AI_PROVIDERS, removeApiKey } from "@/lib/settings";
import { revalidate } from "../lib/revalidate";
import { useBackClose } from "./use-back-close";

const ERASE_WORD = "ERASE";

export function useEraseAllData({ onErased }: { onErased?: () => void } = {}) {
	const [open, setOpen] = useState(false);
	const [typed, setTyped] = useState("");
	const [running, setRunning] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const close = () => {
		if (running) return;
		setOpen(false);
		setTyped("");
		setError(null);
	};
	useBackClose(open, close);

	const canConfirm = !running && typed.trim().toUpperCase() === ERASE_WORD;

	const erase = async () => {
		if (!canConfirm) return;
		setRunning(true);
		setError(null);
		try {
			await Promise.all(AI_PROVIDERS.map((provider) => removeApiKey(provider)));
			await clearMailCredentials();
			await invoke("db_erase_all", { confirm: ERASE_WORD });
			const { migrate } = await import("../db/migrate");
			const { bootstrapDatabase } = await import("@/lib/db/bootstrap-shared");
			await migrate();
			await bootstrapDatabase();
			await revalidate();
			toast.success("All data erased.");
			setOpen(false);
			setTyped("");
			onErased?.();
		} catch (cause) {
			const message = cause instanceof Error ? cause.message : String(cause);
			setError(message);
			toast.error(message);
		} finally {
			setRunning(false);
		}
	};

	return {
		open,
		openDialog: () => setOpen(true),
		close,
		typed,
		setTyped,
		running,
		error,
		canConfirm,
		erase,
	};
}

export type EraseAllDataState = ReturnType<typeof useEraseAllData>;
