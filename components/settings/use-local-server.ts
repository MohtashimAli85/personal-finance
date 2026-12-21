import { useState } from "react";
import {
	clearLocalServer,
	saveLocalServer,
} from "@/app/actions/settings/local-server-mutations";
import {
	listLocalServerModels,
	testLocalServer,
} from "@/app/actions/settings/local-server-test";
import { useActionFeedback } from "@/hooks/use-action-feedback";
import { isSmallModel, OLLAMA_URL } from "@/lib/ai/local-defaults";
import type { LocalServerConfig } from "@/lib/ai/local-server";

export function useLocalServer(initial: LocalServerConfig | null) {
	const [address, setAddress] = useState(initial?.url ?? OLLAMA_URL);
	const [model, setModel] = useState(initial?.model ?? "");
	const [saved, setSaved] = useState(initial !== null);
	const [found, setFound] = useState<string[]>([]);
	const [testing, setTesting] = useState(false);
	const { feedback, isPending, clear, run } = useActionFeedback(
		() => undefined,
	);
	const options = [...new Set([...(model ? [model] : []), ...found])];

	const changeAddress = (value: string) => {
		setAddress(value);
		setFound([]);
	};

	const find = () => {
		clear();
		run(async () => {
			const result = await listLocalServerModels(address);
			if (!result.success) return result;
			setFound(result.models);
			return {
				success: true,
				message: `Found ${result.models.length} models.`,
			};
		});
	};

	const save = () => {
		clear();
		run(
			() => saveLocalServer({ url: address, model }),
			() => setSaved(true),
		);
	};

	const test = () => {
		clear();
		run(async () => {
			setTesting(true);
			try {
				return await testLocalServer({ url: address, model });
			} finally {
				setTesting(false);
			}
		});
	};

	const remove = () => {
		clear();
		run(
			() => clearLocalServer(undefined),
			() => {
				setSaved(false);
				setModel("");
				setFound([]);
			},
		);
	};

	return {
		address,
		changeAddress,
		model,
		setModel,
		options,
		saved,
		smallModel: isSmallModel(model),
		feedback,
		isPending,
		testing,
		find,
		save,
		test,
		remove,
	};
}
