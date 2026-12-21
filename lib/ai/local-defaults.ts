export const OLLAMA_URL = "http://localhost:11434";
export const LM_STUDIO_URL = "http://localhost:1234";
export const RECOMMENDED_LOCAL_MODEL = "qwen3.5:4b";

const SMALL_MODEL_BILLIONS = 4;

export function isSmallModel(model: string): boolean {
	const size = model.match(/(?:^|[:\-_\s])(\d+(?:\.\d+)?)([bm])(?![a-z])/i);
	if (!size) return false;
	const billions =
		size[2].toLowerCase() === "m" ? Number(size[1]) / 1000 : Number(size[1]);
	return billions < SMALL_MODEL_BILLIONS;
}
