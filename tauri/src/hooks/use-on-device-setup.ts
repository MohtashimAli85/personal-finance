import type { OnDeviceSetup } from "@/components/onboarding/on-device-setup";
import { megabytes } from "../lib/format-bytes";
import { useLocalModel } from "./use-local-model";

export function useOnDeviceSetup(): OnDeviceSetup | undefined {
	const { models, percent, error, download } = useLocalModel();
	const model = models[0];
	if (!model) return undefined;
	return {
		sizeLabel: megabytes(model.sizeBytes),
		sizeBytes: model.sizeBytes,
		downloading: model.state.status === "downloading",
		downloaded:
			model.state.status === "ready" || model.state.status === "loaded",
		percent,
		error,
		start: () => void download(model.id),
	};
}
