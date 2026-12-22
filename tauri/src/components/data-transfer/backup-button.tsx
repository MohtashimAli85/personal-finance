import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import PassphraseDialog from "./passphrase-dialog";
import { useBackupFlow } from "./use-backup-flow";

export default function BackupButton() {
	const flow = useBackupFlow();
	return (
		<>
			<Button
				className="h-11 w-full"
				disabled={flow.backingUp}
				onClick={() => flow.setOpen(true)}
			>
				<Download className="size-4" />
				{flow.backingUp ? "Backing up…" : "Back up"}
			</Button>
			<PassphraseDialog
				open={flow.open}
				onOpenChange={flow.setOpen}
				title="Back up your data"
				description="Choose a passphrase to lock the file. If you forget it, the backup can't be opened. AI keys aren't included, so you'll need to add them again."
				confirmLabel="Choose location & back up"
				onSubmit={(passphrase) => void flow.start(passphrase)}
				pending={flow.backingUp}
			/>
		</>
	);
}
