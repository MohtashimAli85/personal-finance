import BackupButton from "./backup-button";
import RestoreButton from "./restore-button";

export default function BackupRestore() {
	return (
		<div className="flex flex-wrap gap-2">
			<BackupButton />
			<RestoreButton />
		</div>
	);
}
