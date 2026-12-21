import { SOURCE_COPY } from "@/app/bank-transactions/source-copy";
import LocalModelCardView from "@/components/settings/local-model-card";
import { useLocalModel } from "../hooks/use-local-model";
import { megabytes } from "../lib/format-bytes";
import { bankSource } from "../lib/platform";

export default function LocalModelCard() {
	const {
		models,
		feedback,
		error,
		busy,
		percent,
		progress,
		download,
		cancel,
		remove,
	} = useLocalModel();
	const noun = SOURCE_COPY[bankSource()].syncNoun;

	return (
		<LocalModelCardView
			models={models.map((model) => {
				const downloading = model.state.status === "downloading";
				const ready = model.state.status === "ready";
				const loaded = model.state.status === "loaded";
				const downloaded = ready || loaded;
				return {
					id: model.id,
					name: "Small AI model",
					description: "works offline",
					sizeLabel: megabytes(model.sizeBytes),
					installed: loaded,
					downloading,
					downloaded,
					verified: downloaded,
				};
			})}
			busy={busy}
			percent={percent}
			progressLabel={
				progress
					? `${megabytes(progress.bytesDownloaded)} of ${megabytes(progress.totalBytes)}`
					: ""
			}
			error={error}
			feedback={feedback}
			onDownload={(id) => void download(id)}
			onCancel={(id) => void cancel(id)}
			onDelete={(id) => void remove(id)}
			description={`Sorts quick add into categories and reads ${noun} on this device. Free, private, works offline. The AI coach needs a cloud key.`}
			removeTitle="Remove the on-device model?"
			removeDescription={`Quick add and ${noun} won't be matched by AI until you download the model again.`}
		/>
	);
}
