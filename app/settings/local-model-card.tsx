import LocalModelCardView from "@/components/settings/local-model-card";
import type { LocalModelStatus } from "@/lib/local-ai/download";
import { megabytes, useLocalModel } from "./use-local-model";

export default function LocalModelCard({
	initial,
}: {
	initial: LocalModelStatus;
}) {
	const {
		status,
		models,
		busy,
		percent,
		progressLabel,
		feedback,
		download,
		remove,
	} = useLocalModel(initial);

	return (
		<LocalModelCardView
			models={models.map((model) => {
				const installed = status.installed === model.id;
				const downloading = status.downloading === model.id;
				return {
					id: model.id,
					name: model.name,
					description: model.description,
					sizeLabel: megabytes(model.size),
					installed,
					downloading,
					downloaded: installed,
					verified: installed,
				};
			})}
			busy={busy}
			percent={percent}
			progressLabel={progressLabel}
			error={status.error}
			feedback={feedback}
			onDownload={(id) => download(id as (typeof models)[number]["id"])}
			onDelete={() => remove()}
		/>
	);
}
