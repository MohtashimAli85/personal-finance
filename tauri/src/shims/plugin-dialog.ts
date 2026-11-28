import { invoke } from "@tauri-apps/api/core";
import type {
	ConfirmDialogOptions,
	DialogFilter,
	MessageDialogOptions,
	MessageDialogResult,
	OpenDialogOptions,
	OpenDialogReturn,
	SaveDialogOptions,
} from "@tauri-apps/plugin-dialog";

type DialogFixture = {
	open?: string | string[] | null;
	save?: string | null;
	queueOpen?: Array<string | string[] | null>;
	queueSave?: Array<string | null>;
};

function fixture(): DialogFixture {
	const store = globalThis as unknown as {
		__pfDialog?: DialogFixture;
		__pfDialogQueueOpen?: Array<string | string[] | null>;
		__pfDialogQueueSave?: Array<string | null>;
	};
	const base = store.__pfDialog ?? {};
	if (store.__pfDialogQueueOpen) base.queueOpen = store.__pfDialogQueueOpen;
	if (store.__pfDialogQueueSave) base.queueSave = store.__pfDialogQueueSave;
	return base;
}

function takeQueueOpen(): string | string[] | null | undefined {
	const store = globalThis as unknown as {
		__pfDialogQueueOpen?: Array<string | string[] | null>;
	};
	if (store.__pfDialogQueueOpen && store.__pfDialogQueueOpen.length > 0) {
		return store.__pfDialogQueueOpen.shift();
	}
	return undefined;
}

function takeQueueSave(): string | null | undefined {
	const store = globalThis as unknown as {
		__pfDialogQueueSave?: Array<string | null>;
	};
	if (store.__pfDialogQueueSave && store.__pfDialogQueueSave.length > 0) {
		return store.__pfDialogQueueSave.shift();
	}
	return undefined;
}

export async function open<T extends OpenDialogOptions>(
	options?: T,
): Promise<OpenDialogReturn<T>> {
	void options;
	const queued = takeQueueOpen();
	if (queued !== undefined) return queued as OpenDialogReturn<T>;
	const fixtureValue = fixture();
	if (fixtureValue.open !== undefined)
		return fixtureValue.open as OpenDialogReturn<T>;
	return null as OpenDialogReturn<T>;
}

export async function save(
	options?: SaveDialogOptions,
): Promise<string | null> {
	const queued = takeQueueSave();
	if (queued !== undefined) return queued;
	const fixtureValue = fixture();
	if (fixtureValue.save !== undefined) return fixtureValue.save ?? null;
	const suggestedName =
		(options?.defaultPath?.split(/[\\/]/).pop() ?? "") || "untitled";
	return invoke<string | null>("pf_default_save_path", { suggestedName }).catch(
		() => null,
	);
}

export async function message(
	messageText: string,
	options?: string | MessageDialogOptions,
): Promise<MessageDialogResult> {
	void messageText;
	void options;
	return "Ok";
}

export async function ask(
	messageText: string,
	options?: string | ConfirmDialogOptions,
): Promise<boolean> {
	void messageText;
	void options;
	return true;
}

export async function confirm(
	messageText: string,
	options?: string | ConfirmDialogOptions,
): Promise<boolean> {
	void messageText;
	void options;
	return true;
}

export type { DialogFilter };
