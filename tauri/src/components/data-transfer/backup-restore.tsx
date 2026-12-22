import BackupButton from "./backup-button";
import RestoreButton from "./restore-button";

export default function BackupRestore() {
	return (
		<div className="flex flex-col gap-3">
			<BackupButton />
			<RestoreButton />
		</div>
	);
}
