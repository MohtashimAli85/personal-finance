import { invoke } from "@tauri-apps/api/core";
import { appCacheDir, join } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { mkdir, readFile, remove, writeFile } from "@tauri-apps/plugin-fs";
import { useCallback, useEffect, useRef, useState } from "react";
import { revalidate } from "../lib/revalidate";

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

function isContentUri(path: string): boolean {
	return path.startsWith("content://");
}

async function copyContentUriToCache(uri: string): Promise<string> {
	const cacheDir = await appCacheDir();
	await mkdir(cacheDir, { recursive: true }).catch(() => undefined);
	const name = `pf-import-${Date.now()}-${Math.floor(Math.random() * 1e9)}.sqlite`;
	const destination = await join(cacheDir, name);
	const bytes = await readFile(uri);
	await writeFile(destination, bytes);
	return destination;
}

export function useImportData() {
	const [sourcePath, setSourcePath] = useState<string | null>(null);
	const [plan, setPlan] = useState<ImportPlan | null>(null);
	const [replace, setReplace] = useState(false);
	const [running, setRunning] = useState(false);
	const [result, setResult] = useState<ImportResult | null>(null);
	const [error, setError] = useState<string | null>(null);
	const tempCopyRef = useRef<string | null>(null);

	const clearTempCopy = useCallback(async () => {
		const temp = tempCopyRef.current;
		tempCopyRef.current = null;
		if (temp) await remove(temp).catch(() => undefined);
	}, []);

	const chooseFile = useCallback(async () => {
		setRunning(true);
		setError(null);
		try {
			await clearTempCopy();
			const selected = await open({
				multiple: false,
				directory: false,
				filters: [
					{
						name: "SQLite database",
						extensions: ["sqlite", "db", "sqlite3"],
					},
				],
			});
			if (typeof selected !== "string") return;
			let effectivePath = selected;
			if (isContentUri(selected)) {
				effectivePath = await copyContentUriToCache(selected);
				tempCopyRef.current = effectivePath;
			}
			setSourcePath(selected);
			setResult(null);
			const nextPlan = await invoke<ImportPlan>("db_import_plan", {
				sourcePath: effectivePath,
			});
			setPlan(nextPlan);
		} catch (cause) {
			setPlan(null);
			setError(cause instanceof Error ? cause.message : String(cause));
		} finally {
			setRunning(false);
		}
	}, [clearTempCopy]);

	const runImport = useCallback(async () => {
		if (!sourcePath) return;
		setRunning(true);
		setError(null);
		setResult(null);
		try {
			let effectivePath = sourcePath;
			if (isContentUri(sourcePath)) {
				if (!tempCopyRef.current) {
					effectivePath = await copyContentUriToCache(sourcePath);
					tempCopyRef.current = effectivePath;
				} else {
					effectivePath = tempCopyRef.current;
				}
			}
			const nextResult = await invoke<ImportResult>("db_import", {
				sourcePath: effectivePath,
				replace,
			});
			setResult(nextResult);
			await revalidate();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : String(cause));
		} finally {
			setRunning(false);
			await clearTempCopy();
		}
	}, [clearTempCopy, replace, sourcePath]);

	useEffect(() => {
		return () => {
			void clearTempCopy();
		};
	}, [clearTempCopy]);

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
