import { save } from "@tauri-apps/plugin-dialog";
import { useState } from "react";
import { toDateKey } from "@/lib/date";
import { useBackupRestore } from "../../hooks/use-backup-restore";

export function useBackupFlow() {
	const { backingUp, backup } = useBackupRestore();
	const [open, setOpen] = useState(false);

	const start = async (passphrase: string) => {
		const path = await save({
			defaultPath: `personal-finance-${toDateKey(new Date())}.pfbackup`,
			filters: [{ name: "Personal Finance backup", extensions: ["pfbackup"] }],
		});
		if (!path) return;
		try {
			await backup(path, passphrase);
			setOpen(false);
		} catch {
			// the error is already shown as a toast
		}
	};

	return { backingUp, open, setOpen, start };
}
