import type {
	LanguageModelV4,
	LanguageModelV4CallOptions,
} from "@ai-sdk/provider";
import { InvalidToolApprovalSignatureError } from "ai";
import type { AiProvider, ApiKeySource } from "@/lib/settings";
import { describeAiError, isKeyRejected } from "./errors";
import { SET_UP_AI_MESSAGE } from "./labels";
import type { ModelProvider, ResolvedModel } from "./models";

export interface FailedAttempt {
	provider: ModelProvider;
	model: string;
	error: unknown;
}

export class AllModelsFailedError extends Error {
	constructor(readonly attempts: FailedAttempt[]) {
		super(
			attempts.length
				? `All AI models failed (${attempts.map((a) => a.model).join(", ")})`
				: "No AI model is configured",
		);
		this.name = "AllModelsFailedError";
	}

	get last(): FailedAttempt | undefined {
		return this.attempts.at(-1);
	}
}

/**
 * Tries each model in order until one accepts the request. Failures surface
 * when the provider responds (bad key, rate limit, outage, offline), before
 * any tokens stream, so falling through is invisible to the user. Once a model
 * answers, later steps of the same request start from it.
 */
export function createFallbackModel(
	models: ResolvedModel[],
	onModelUsed?: (model: ResolvedModel) => void,
): LanguageModelV4 {
	let startIndex = 0;
	const deadProviders = new Set<ModelProvider>();

	async function attempt<T>(
		options: LanguageModelV4CallOptions,
		call: (model: LanguageModelV4) => PromiseLike<T>,
	): Promise<T> {
		const attempts: FailedAttempt[] = [];
		for (let index = startIndex; index < models.length; index++) {
			const entry = models[index];
			if (deadProviders.has(entry.provider)) continue;
			try {
				const result = await call(entry.languageModel);
				startIndex = index;
				onModelUsed?.(entry);
				return result;
			} catch (error) {
				if (options.abortSignal?.aborted) throw error;
				attempts.push({ provider: entry.provider, model: entry.model, error });
				if (isKeyRejected(error)) deadProviders.add(entry.provider);
				console.error(
					`[ai] ${entry.model} failed:`,
					error instanceof Error ? error.message.slice(0, 200) : error,
				);
			}
		}
		throw new AllModelsFailedError(attempts);
	}

	return {
		specificationVersion: "v4",
		provider: "fallback",
		modelId: models.map((m) => m.model).join(","),
		supportedUrls: {},
		doGenerate: (options) =>
			attempt(options, (model) => model.doGenerate(options)),
		doStream: (options) => attempt(options, (model) => model.doStream(options)),
	};
}

export function describeChatError(
	error: unknown,
	keySource?: (provider: AiProvider) => ApiKeySource,
): string {
	if (error instanceof AllModelsFailedError) {
		const cloudFailures = error.attempts.filter((a) => a.provider !== "local");
		const last = cloudFailures.at(-1) ?? error.last;
		if (!last) return SET_UP_AI_MESSAGE;
		const message = describeAiError(last.error, last.provider, {
			source:
				last.provider === "local" ? undefined : keySource?.(last.provider),
			model: last.model,
		});
		return error.attempts.length > 1
			? `${message} (tried ${error.attempts.length} models)`
			: message;
	}
	if (error instanceof Error && error.name === "AbortError") {
		return "The response was stopped.";
	}
	if (InvalidToolApprovalSignatureError.isInstance(error)) {
		return "This approval has expired. Ask again.";
	}
	console.error("[ai] chat error:", error);
	return "Something went wrong while answering. Try again.";
}
