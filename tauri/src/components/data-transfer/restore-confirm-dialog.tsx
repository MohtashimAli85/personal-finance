import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import type { BackupRestorePlan } from "../../hooks/use-backup-restore";
import { summarizeBackup } from "./backup-summary";

export default function RestoreConfirmDialog({
	open,
	plan,
	restoring,
	onClose,
	onRestore,
}: {
	open: boolean;
	plan: BackupRestorePlan | null;
	restoring: boolean;
	onClose: () => void;
	onRestore: () => void;
}) {
	return (
		<Dialog open={open} onOpenChange={(next) => !next && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Restore this backup?</DialogTitle>
					<DialogDescription>
						AI keys aren&apos;t included, so you&apos;ll need to add them again.
					</DialogDescription>
				</DialogHeader>
				{plan && (
					<div className="flex flex-col gap-2">
						<p className="text-sm font-medium">
							{summarizeBackup(plan.tables)}
						</p>
						{plan.target_non_empty && (
							<p className="text-sm text-destructive">
								This replaces everything in the app now.
							</p>
						)}
					</div>
				)}
				<DialogFooter>
					<Button variant="outline" disabled={restoring} onClick={onClose}>
						Cancel
					</Button>
					<Button disabled={restoring} onClick={onRestore}>
						{restoring ? "Restoring…" : "Restore"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
