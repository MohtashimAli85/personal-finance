import { open } from "@tauri-apps/plugin-dialog";
import { Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import {
	type BackupRestorePlan,
	useBackupRestore,
} from "../../hooks/use-backup-restore";
import PassphraseDialog from "./passphrase-dialog";

export default function RestoreButton() {
	const { restoring, restorePlan, restore } = useBackupRestore();
	const [sourcePath, setSourcePath] = useState<string | null>(null);
	const [passphrase, setPassphrase] = useState("");
	const [plan, setPlan] = useState<BackupRestorePlan | null>(null);
	const [error, setError] = useState<string | null>(null);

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

	const requestPlan = async (passphraseValue: string) => {
		if (!sourcePath) return;
		setError(null);
		try {
			const nextPlan = await restorePlan(sourcePath, passphraseValue);
			setPassphrase(passphraseValue);
			setPlan(nextPlan);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
		}
	};

	const doRestore = async () => {
		if (!sourcePath) return;
		try {
			await restore(sourcePath, passphrase);
			setSourcePath(null);
			setPlan(null);
			setPassphrase("");
		} catch {
			// error surfaced via toast
		}
	};

	return (
		<>
			<Button
				variant="outline"
				className="w-full"
				disabled={restoring}
				onClick={() => void pickFile()}
			>
				<Upload className="size-4" />
				{restoring ? "Restoring…" : "Restore"}
			</Button>
			<PassphraseDialog
				open={sourcePath !== null && plan === null}
				onOpenChange={(next) => {
					if (!next) {
						setSourcePath(null);
						setPlan(null);
						setError(null);
					}
				}}
				title="Restore a backup"
				description="Enter the backup's passphrase to check it and see what will be restored."
				confirmLabel="Check backup"
				onSubmit={(value) => void requestPlan(value)}
				pending={restoring}
				extra={
					error ? (
						<p className="text-sm text-destructive wrap-anywhere">{error}</p>
					) : null
				}
			/>
			<Dialog
				open={sourcePath !== null && plan !== null}
				onOpenChange={(next) => {
					if (!next) {
						setSourcePath(null);
						setPlan(null);
					}
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Confirm restore</DialogTitle>
						<DialogDescription>
							Restoring replaces your current data in this app with the backup.
							API keys are not in the backup and stay in your secure store.
						</DialogDescription>
					</DialogHeader>
					{plan && (
						<div className="flex flex-col gap-2">
							<p className="text-sm text-destructive">
								This erases your current data before restoring.
							</p>
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>Table</TableHead>
										<TableHead className="text-right">Rows</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{plan.tables.map((table) => (
										<TableRow key={table.table}>
											<TableCell>{table.table}</TableCell>
											<TableCell className="text-right">{table.rows}</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
						</div>
					)}
					<DialogFooter>
						<Button
							variant="outline"
							disabled={restoring}
							onClick={() => {
								setSourcePath(null);
								setPlan(null);
							}}
						>
							Cancel
						</Button>
						<Button disabled={restoring} onClick={() => void doRestore()}>
							{restoring ? "Restoring…" : "Replace current data & restore"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}
