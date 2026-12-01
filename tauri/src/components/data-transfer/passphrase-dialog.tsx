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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BACKUP_MIN_PASSPHRASE_LENGTH } from "../../hooks/use-backup-restore";

export default function PassphraseDialog({
	open,
	onOpenChange,
	title,
	description,
	confirmLabel,
	onSubmit,
	pending,
	extra,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description: string;
	confirmLabel: string;
	onSubmit: (passphrase: string) => void;
	pending: boolean;
	extra?: React.ReactNode;
}) {
	const [passphrase, setPassphrase] = useState("");
	const [error, setError] = useState<string | null>(null);

	const close = (next: boolean) => {
		if (!next) {
			setPassphrase("");
			setError(null);
		}
		onOpenChange(next);
	};

	const submit = () => {
		if (passphrase.length < BACKUP_MIN_PASSPHRASE_LENGTH) {
			setError(
				`Passphrase must be at least ${BACKUP_MIN_PASSPHRASE_LENGTH} characters.`,
			);
			return;
		}
		setError(null);
		onSubmit(passphrase);
	};

	return (
		<Dialog open={open} onOpenChange={close}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-2">
					<Label htmlFor="passphrase">Passphrase</Label>
					<Input
						id="passphrase"
						type="password"
						value={passphrase}
						disabled={pending}
						autoComplete="new-password"
						onChange={(event) => setPassphrase(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Enter" && !pending) submit();
						}}
					/>
					<p className="text-xs text-muted-foreground">
						At least {BACKUP_MIN_PASSPHRASE_LENGTH} characters. Not stored.
					</p>
					{error && (
						<p className="text-sm text-destructive wrap-anywhere">{error}</p>
					)}
				</div>
				{extra}
				<DialogFooter>
					<Button
						variant="outline"
						disabled={pending}
						onClick={() => close(false)}
					>
						Cancel
					</Button>
					<Button
						disabled={pending || passphrase.length === 0}
						onClick={submit}
					>
						{pending ? "Working…" : confirmLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
