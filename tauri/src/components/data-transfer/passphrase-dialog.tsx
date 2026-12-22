import { EyeIcon, EyeOffIcon } from "lucide-react";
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
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { keepFocus } from "@/lib/keep-focus";
import { BACKUP_MIN_PASSPHRASE_LENGTH } from "../../hooks/use-backup-restore";
import { usePassphraseDialog } from "./use-passphrase-dialog";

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
	const dialog = usePassphraseDialog({ open, onOpenChange, onSubmit });

	return (
		<Dialog open={open} onOpenChange={dialog.close}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-2">
					<Label htmlFor="passphrase">Passphrase</Label>
					<InputGroup>
						<InputGroupInput
							id="passphrase"
							type={dialog.visible ? "text" : "password"}
							value={dialog.passphrase}
							disabled={pending}
							autoComplete="new-password"
							autoCapitalize="off"
							autoCorrect="off"
							spellCheck={false}
							onChange={(event) => dialog.setPassphrase(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter" && !pending) dialog.submit();
							}}
						/>
						<InputGroupAddon align="inline-end">
							<InputGroupButton
								size="icon-sm"
								className="size-11 md:size-8"
								aria-label={
									dialog.visible ? "Hide passphrase" : "Show passphrase"
								}
								disabled={pending}
								onMouseDown={keepFocus}
								onClick={dialog.toggleVisible}
							>
								{dialog.visible ? <EyeOffIcon /> : <EyeIcon />}
							</InputGroupButton>
						</InputGroupAddon>
					</InputGroup>
					<p className="text-xs text-muted-foreground">
						At least {BACKUP_MIN_PASSPHRASE_LENGTH} characters. Not stored.
					</p>
					{dialog.error && (
						<p className="text-sm text-destructive wrap-anywhere">
							{dialog.error}
						</p>
					)}
				</div>
				{extra}
				<DialogFooter>
					<Button
						variant="outline"
						disabled={pending}
						onClick={() => dialog.close(false)}
					>
						Cancel
					</Button>
					<Button
						disabled={pending || dialog.passphrase.length === 0}
						onClick={dialog.submit}
					>
						{pending ? "Working…" : confirmLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
