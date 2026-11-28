import { invoke } from "@tauri-apps/api/core";

type EventCallback<T> = (event: {
	event: string;
	id: number;
	payload: T;
}) => void;
type UnlistenFn = () => void;

let nextId = 1;

export async function listen<T>(
	event: string,
	handler: EventCallback<T>,
): Promise<UnlistenFn> {
	const id = nextId++;
	if (event !== "llm-download-progress") {
		return () => {};
	}
	let stopped = false;
	let lastKey = "";
	const poll = async () => {
		while (!stopped) {
			try {
				const status = await invoke<{
					models: {
						id: string;
						state:
							| {
									status: "downloading";
									bytesDownloaded: number;
									totalBytes: number;
							  }
							| { status: string };
					}[];
				}>("llm_status");
				for (const model of status.models) {
					const state = model.state;
					if (state.status !== "downloading") continue;
					const downloading = state as {
						status: "downloading";
						bytesDownloaded: number;
						totalBytes: number;
					};
					const payload = {
						modelId: model.id,
						bytesDownloaded: downloading.bytesDownloaded,
						totalBytes: downloading.totalBytes,
					};
					const key = `${payload.modelId}:${payload.bytesDownloaded}:${payload.totalBytes}`;
					if (key === lastKey) continue;
					lastKey = key;
					handler({ event, id, payload: payload as T });
				}
			} catch {
				// ignore polling errors
			}
			await new Promise((resolve) => setTimeout(resolve, 250));
		}
	};
	void poll();
	return () => {
		stopped = true;
	};
}

export async function once<T>(
	event: string,
	handler: EventCallback<T>,
): Promise<UnlistenFn> {
	let unlisten: UnlistenFn = () => {};
	unlisten = await listen<T>(event, (e) => {
		unlisten();
		handler(e);
	});
	return unlisten;
}

export async function emit() {}

export enum TauriEvent {}
