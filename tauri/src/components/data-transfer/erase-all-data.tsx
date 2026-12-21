import { invoke } from "@tauri-apps/api/core";
import { Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardAction,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { revalidate } from "../../lib/revalidate";

const ERASE_WORD = "ERASE";

export default function EraseAllData() {
	const [open, setOpen] = useState(false);
	const [confirmation, setConfirmation] = useState("");
	const [running, setRunning] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const erase = async () => {
		if (confirmation !== ERASE_WORD) return;
		setRunning(true);
		setError(null);
		try {
			await invoke("db_erase_all", { confirm: ERASE_WORD });
			const { migrate } = await import("../../db/migrate");
			const { bootstrapDatabase } = await import("@/lib/db/bootstrap-shared");
			await migrate();
			await bootstrapDatabase();
			await revalidate();
			toast.success("All data erased.");
			setOpen(false);
			setConfirmation("");
		} catch (cause) {
			const message = cause instanceof Error ? cause.message : String(cause);
			setError(message);
			toast.error(message);
		} finally {
			setRunning(false);
		}
	};

	return (
		<>
			<Card className="border-destructive/40">
				<CardHeader>
					<CardTitle className="flex items-center gap-2 text-base text-destructive">
						<TriangleAlert className="size-4" />
						Erase all data
					</CardTitle>
					<CardDescription>
						Delete every account, transaction and setting on this device. This
						can&apos;t be undone.
					</CardDescription>
					<CardAction>
						<Button
							variant="destructive"
							disabled={running}
							onClick={() => setOpen(true)}
						>
							<Trash2 className="size-4" />
							Erase all data
						</Button>
					</CardAction>
				</CardHeader>
			</Card>
			<Dialog
				open={open}
				onOpenChange={(next) => {
					if (!next) {
						setOpen(false);
						setConfirmation("");
						setError(null);
					}
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Erase all data</DialogTitle>
						<DialogDescription>
							This wipes every table in your app — accounts, transactions,
							categories, settings. Secrets in your device&apos;s secure store
							are kept. The schema and your database key are not removed; fresh
							starter data is re-seeded. This cannot be undone. Back up first.
						</DialogDescription>
					</DialogHeader>
					<div className="flex flex-col gap-2">
						<Label htmlFor="erase-confirmation">
							Type {ERASE_WORD} to confirm
						</Label>
						<Input
							id="erase-confirmation"
							value={confirmation}
							disabled={running}
							autoComplete="off"
							onChange={(event) => setConfirmation(event.target.value)}
						/>
					</div>
					{error && <p className="text-sm text-destructive">{error}</p>}
					<DialogFooter>
						<Button
							variant="outline"
							disabled={running}
							onClick={() => setOpen(false)}
						>
							Cancel
						</Button>
						<Button
							variant="destructive"
							disabled={running || confirmation !== ERASE_WORD}
							onClick={() => void erase()}
						>
							{running ? "Erasing…" : `Erase — type ${ERASE_WORD}`}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}
