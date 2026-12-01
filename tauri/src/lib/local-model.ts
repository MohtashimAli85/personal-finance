import { invoke } from "@tauri-apps/api/core";

type ModelState =
	| { status: "not_downloaded" }
	| { status: "downloading"; bytesDownloaded: number; totalBytes: number }
	| { status: "ready" }
	| { status: "loaded" };

type LlmStatus = {
	models: { id: string; state: ModelState }[];
};

export async function readyLocalModelId(): Promise<string | null> {
	try {
		const status = await invoke<LlmStatus>("llm_status");
		const model = status.models.find(
			(m) => m.state.status === "ready" || m.state.status === "loaded",
		);
		return model?.id ?? null;
	} catch {
		return null;
	}
}
