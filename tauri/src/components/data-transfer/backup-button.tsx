import { save } from "@tauri-apps/plugin-dialog";
import { Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toDateKey } from "@/lib/date";
import { useBackupRestore } from "../../hooks/use-backup-restore";
import PassphraseDialog from "./passphrase-dialog";

export default function BackupButton() {
	const { backingUp, backup } = useBackupRestore();
	const [open, setOpen] = useState(false);

	const startBackup = async (passphrase: string) => {
		const defaultName = `personal-finance-${toDateKey(new Date())}.pfbackup`;
		const path = await save({
			defaultPath: defaultName,
			filters: [{ name: "Personal Finance backup", extensions: ["pfbackup"] }],
		});
		if (!path) return;
		try {
			await backup(path, passphrase);
			setOpen(false);
		} catch {
			// error surfaced via toast
		}
	};

	return (
		<>
			<Button
				className="w-full"
				disabled={backingUp}
				onClick={() => setOpen(true)}
			>
				<Download className="size-4" />
				{backingUp ? "Backing up…" : "Back up"}
			</Button>
			<PassphraseDialog
				open={open}
				onOpenChange={setOpen}
				title="Back up your data"
				description="Choose a passphrase to encrypt the backup. API keys are not included; they stay in your device's secure store."
				confirmLabel="Choose location & back up"
				onSubmit={(passphrase) => void startBackup(passphrase)}
				pending={backingUp}
			/>
		</>
	);
}
