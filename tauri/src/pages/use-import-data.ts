import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useCallback, useState } from "react";

export type ImportTableCount = {
	table: string;
	rows: number;
};

export type ImportPlan = {
	tables: ImportTableCount[];
	target_non_empty: boolean;
	skipped_secret_keys: string[];
};

export type ImportResult = {
	tables: ImportTableCount[];
	skipped_secret_keys: string[];
};

export function useImportData() {
	const [sourcePath, setSourcePath] = useState<string | null>(null);
	const [plan, setPlan] = useState<ImportPlan | null>(null);
	const [replace, setReplace] = useState(false);
	const [running, setRunning] = useState(false);
	const [result, setResult] = useState<ImportResult | null>(null);
	const [error, setError] = useState<string | null>(null);

	const chooseFile = useCallback(async () => {
		setRunning(true);
		setError(null);
		try {
			const selected = await open({
				multiple: false,
				directory: false,
				filters: [{ name: "SQLite database", extensions: ["sqlite", "db"] }],
			});
			if (typeof selected !== "string") return;
			setSourcePath(selected);
			setResult(null);
			const nextPlan = await invoke<ImportPlan>("db_import_plan", {
				sourcePath: selected,
			});
			setPlan(nextPlan);
		} catch (cause) {
			setPlan(null);
			setError(cause instanceof Error ? cause.message : String(cause));
		} finally {
			setRunning(false);
		}
	}, []);

	const runImport = useCallback(async () => {
		if (!sourcePath) return;
		setRunning(true);
		setError(null);
		setResult(null);
		try {
			const nextResult = await invoke<ImportResult>("db_import", {
				sourcePath,
				replace,
			});
			setResult(nextResult);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
		} finally {
			setRunning(false);
		}
	}, [replace, sourcePath]);

	return {
		sourcePath,
		plan,
		replace,
		setReplace,
		running,
		result,
		error,
		chooseFile,
		runImport,
	};
}
