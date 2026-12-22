import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import PassphraseDialog from "./passphrase-dialog";
import RestoreConfirmDialog from "./restore-confirm-dialog";
import { useRestoreFlow } from "./use-restore-flow";

export default function RestoreButton() {
	const flow = useRestoreFlow();
	return (
		<>
			<Button
				variant="outline"
				className="h-11 w-full"
				disabled={flow.restoring}
				onClick={() => void flow.pickFile()}
			>
				<Upload className="size-4" />
				{flow.restoring ? "Restoring…" : "Restore a backup"}
			</Button>
			<PassphraseDialog
				open={flow.passphraseOpen}
				onOpenChange={(next) => !next && flow.closePassphrase()}
				title="Restore a backup"
				description="Enter the passphrase you used when you made this backup."
				confirmLabel="Check backup"
				onSubmit={(value) => void flow.checkPassphrase(value)}
				pending={flow.restoring}
				extra={
					flow.error ? (
						<p className="text-sm text-destructive wrap-anywhere">
							{flow.error}
						</p>
					) : null
				}
			/>
			<RestoreConfirmDialog
				open={flow.confirmOpen}
				plan={flow.plan}
				restoring={flow.restoring}
				onClose={flow.closeConfirm}
				onRestore={() => void flow.confirmRestore()}
			/>
		</>
	);
}
