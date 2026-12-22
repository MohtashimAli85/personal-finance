import { open } from "@tauri-apps/plugin-dialog";
import { useState } from "react";
import {
	type BackupRestorePlan,
	useBackupRestore,
} from "../../hooks/use-backup-restore";

export function useRestoreFlow() {
	const { restoring, restorePlan, restore } = useBackupRestore();
	const [sourcePath, setSourcePath] = useState<string | null>(null);
	const [passphrase, setPassphrase] = useState("");
	const [plan, setPlan] = useState<BackupRestorePlan | null>(null);
	const [error, setError] = useState<string | null>(null);

	const reset = () => {
		setSourcePath(null);
		setPlan(null);
		setError(null);
	};

	const pickFile = async () => {
		setError(null);
		const selected = await open({
			multiple: false,
			directory: false,
			filters: [{ name: "Personal Finance backup", extensions: ["pfbackup"] }],
		});
		if (typeof selected !== "string") return;
		setSourcePath(selected);
		setPlan(null);
	};

	const checkPassphrase = async (value: string) => {
		if (!sourcePath) return;
		setError(null);
		try {
			const nextPlan = await restorePlan(sourcePath, value);
			setPassphrase(value);
			setPlan(nextPlan);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
		}
	};

	const confirmRestore = async () => {
		if (!sourcePath) return;
		try {
			await restore(sourcePath, passphrase);
			reset();
			setPassphrase("");
		} catch {
			// the error is already shown as a toast
		}
	};

	return {
		restoring,
		plan,
		error,
		pickFile,
		checkPassphrase,
		confirmRestore,
		closePassphrase: reset,
		closeConfirm: reset,
		passphraseOpen: sourcePath !== null && plan === null,
		confirmOpen: sourcePath !== null && plan !== null,
	};
}
