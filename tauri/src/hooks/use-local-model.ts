import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Feedback } from "@/hooks/use-action-feedback";

type ModelState =
	| { status: "not_downloaded" }
	| { status: "downloading"; bytesDownloaded: number; totalBytes: number }
	| { status: "ready" }
	| { status: "loaded" };

export type LlmModelStatus = {
	id: string;
	name: string;
	fileName: string;
	sizeBytes: number;
	state: ModelState;
};

type LlmStatus = { models: LlmModelStatus[] };

export function useLocalModel() {
	const [models, setModels] = useState<LlmModelStatus[]>([]);
	const [feedback, setFeedback] = useState<Feedback>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const activeDownload = useRef<string | null>(null);

	const refresh = useCallback(async () => {
		try {
			const status = await invoke<LlmStatus>("llm_status");
			setModels(status.models);
			const downloading = status.models.find(
				(m) => m.state.status === "downloading",
			);
			activeDownload.current = downloading?.id ?? null;
			return status.models;
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
			return [];
		}
	}, []);

	useEffect(() => {
		// oxlint-disable-next-line react-hooks-js/set-state-in-effect -- initial fetch from Tauri command
		void refresh();
	}, [refresh]);

	useEffect(() => {
		let unlisten: (() => void) | undefined;
		void listen<{
			modelId: string;
			bytesDownloaded: number;
			totalBytes: number;
		}>("llm-download-progress", (event) => {
			const { modelId, bytesDownloaded, totalBytes } = event.payload;
			setModels((prev) =>
				prev.map((model) =>
					model.id === modelId
						? {
								...model,
								state: {
									status: "downloading",
									bytesDownloaded,
									totalBytes,
								},
							}
						: model,
				),
			);
		}).then((fn) => {
			unlisten = fn;
		});
		return () => {
			unlisten?.();
		};
	}, []);

	const download = useCallback(
		async (modelId: string) => {
			setFeedback(null);
			setError(null);
			setBusy(true);
			activeDownload.current = modelId;
			try {
				const status = await invoke<LlmModelStatus>("llm_download", {
					modelId,
				});
				setModels((prev) => prev.map((m) => (m.id === modelId ? status : m)));
				setFeedback({ tone: "success", text: "Model downloaded." });
			} catch (e) {
				const message = e instanceof Error ? e.message : String(e);
				setError(message);
				setFeedback({ tone: "error", text: message });
				await refresh();
			} finally {
				activeDownload.current = null;
				setBusy(false);
				await refresh();
			}
		},
		[refresh],
	);

	const cancel = useCallback(
		async (modelId: string) => {
			setFeedback(null);
			setError(null);
			try {
				const status = await invoke<LlmModelStatus>("llm_cancel_download", {
					modelId,
				});
				setModels((prev) => prev.map((m) => (m.id === modelId ? status : m)));
			} catch (e) {
				const message = e instanceof Error ? e.message : String(e);
				setError(message);
				await refresh();
			}
		},
		[refresh],
	);

	const remove = useCallback(async (modelId: string) => {
		setFeedback(null);
		setError(null);
		setBusy(true);
		try {
			const status = await invoke<LlmModelStatus>("llm_delete", { modelId });
			setModels((prev) => prev.map((m) => (m.id === modelId ? status : m)));
			setFeedback({ tone: "success", text: "Model removed." });
		} catch (e) {
			const message = e instanceof Error ? e.message : String(e);
			setError(message);
			setFeedback({ tone: "error", text: message });
		} finally {
			setBusy(false);
		}
	}, []);

	const unload = useCallback(async (modelId: string) => {
		try {
			const status = await invoke<LlmModelStatus>("llm_unload", { modelId });
			setModels((prev) => prev.map((m) => (m.id === modelId ? status : m)));
		} catch {
			// unload is best-effort
		}
	}, []);

	const downloadingModel = models.find((m) => m.state.status === "downloading");
	const progress =
		downloadingModel?.state.status === "downloading"
			? downloadingModel.state
			: null;
	const percent = progress
		? Math.round((progress.bytesDownloaded / progress.totalBytes) * 100)
		: 0;

	return {
		models,
		feedback,
		error,
		busy: busy || !!downloadingModel,
		percent,
		progress,
		download,
		cancel,
		remove,
		unload,
		refresh,
	};
}
