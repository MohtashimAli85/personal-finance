import { useState } from "react";
import { BACKUP_MIN_PASSPHRASE_LENGTH } from "../../hooks/use-backup-restore";

export function usePassphraseDialog({
	open,
	onOpenChange,
	onSubmit,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onSubmit: (passphrase: string) => void;
}) {
	const [passphrase, setPassphrase] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [visible, setVisible] = useState(false);

	const [wasOpen, setWasOpen] = useState(open);
	if (wasOpen !== open) {
		setWasOpen(open);
		if (!open) setVisible(false);
	}

	const close = (next: boolean) => {
		if (!next) {
			setPassphrase("");
			setError(null);
			setVisible(false);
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

	return {
		passphrase,
		setPassphrase,
		error,
		visible,
		toggleVisible: () => setVisible((next) => !next),
		close,
		submit,
	};
}
