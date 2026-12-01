import { invoke } from "@tauri-apps/api/core";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { withLocalDestination, withLocalSource } from "../lib/content-uri";
import { revalidate } from "../lib/revalidate";

export type BackupRestorePlan = {
	tables: { table: string; rows: number }[];
	target_non_empty: boolean;
	skipped_secret_keys: string[];
};

export type BackupRestoreResult = {
	tables: { table: string; rows: number }[];
	skipped_secret_keys: string[];
};

const MIN_PASSPHRASE_LENGTH = 8;
const BACKUP_EXTENSION = "pfbackup";

export function useBackupRestore() {
	const [backingUp, setBackingUp] = useState(false);
	const [restoring, setRestoring] = useState(false);

	const backup = useCallback(async (destPath: string, passphrase: string) => {
		if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
			throw new Error(
				`Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`,
			);
		}
		setBackingUp(true);
		try {
			await withLocalDestination(destPath, BACKUP_EXTENSION, (localPath) =>
				invoke("db_backup", { destPath: localPath, passphrase }),
			);
			toast.success("Backup written.");
		} catch (error) {
			toast.error(error instanceof Error ? error.message : String(error));
			throw error;
		} finally {
			setBackingUp(false);
		}
	}, []);

	const restorePlan = useCallback(
		async (
			sourcePath: string,
			passphrase: string,
		): Promise<BackupRestorePlan> => {
			if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
				throw new Error(
					`Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`,
				);
			}
			return withLocalSource(sourcePath, BACKUP_EXTENSION, (localPath) =>
				invoke<BackupRestorePlan>("db_restore_plan", {
					sourcePath: localPath,
					passphrase,
				}),
			);
		},
		[],
	);

	const restore = useCallback(
		async (sourcePath: string, passphrase: string) => {
			if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
				throw new Error(
					`Passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`,
				);
			}
			setRestoring(true);
			try {
				const result = await withLocalSource(
					sourcePath,
					BACKUP_EXTENSION,
					(localPath) =>
						invoke<BackupRestoreResult>("db_restore", {
							sourcePath: localPath,
							passphrase,
						}),
				);
				await revalidate();
				toast.success("Restore finished.");
				return result;
			} catch (error) {
				toast.error(error instanceof Error ? error.message : String(error));
				throw error;
			} finally {
				setRestoring(false);
			}
		},
		[],
	);

	return { backingUp, restoring, backup, restorePlan, restore };
}

export const BACKUP_MIN_PASSPHRASE_LENGTH = MIN_PASSPHRASE_LENGTH;
