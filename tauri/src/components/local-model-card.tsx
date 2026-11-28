import LocalModelCardView from "@/components/settings/local-model-card";
import { useLocalModel } from "../hooks/use-local-model";

const megabytes = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;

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

	return (
		<LocalModelCardView
			models={models.map((model) => {
				const downloading = model.state.status === "downloading";
				const ready = model.state.status === "ready";
				const loaded = model.state.status === "loaded";
				const downloaded = ready || loaded;
				return {
					id: model.id,
					name: model.name,
					description:
						"Picks categories for quick add on this device. Free, private, and works offline.",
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
			description="Download a model to pick categories for quick add on this device. It is free, private, and works offline."
			removeTitle="Remove the on-device model?"
			removeDescription="Quick add won't be able to match categories automatically until you download the model again."
		/>
	);
}
