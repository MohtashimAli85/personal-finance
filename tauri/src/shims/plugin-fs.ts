import { invoke } from "@tauri-apps/api/core";

type AnyOptions = Record<string, unknown> | undefined;

const baseDir = (options: AnyOptions): string | undefined =>
	options && typeof options.baseDir === "number"
		? String(options.baseDir)
		: undefined;

export async function readFile(
	path: string | URL,
	options?: AnyOptions,
): Promise<Uint8Array> {
	const data = await invoke<number[] | ArrayBuffer>("pf_fs_read_file", {
		path: String(path),
		baseDir: baseDir(options),
	});
	if (data instanceof ArrayBuffer) return new Uint8Array(data);
	return Uint8Array.from(data ?? []);
}

export async function readTextFile(
	path: string | URL,
	options?: AnyOptions,
): Promise<string> {
	return invoke<string>("pf_fs_read_text_file", {
		path: String(path),
		baseDir: baseDir(options),
	});
}

export async function writeFile(
	path: string | URL,
	data: Uint8Array | ReadableStream<Uint8Array>,
	options?: AnyOptions,
): Promise<void> {
	let bytes: number[];
	if (data instanceof ReadableStream) {
		const reader = data.getReader();
		const chunks: Uint8Array[] = [];
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (value) chunks.push(value);
		}
		const merged = new Uint8Array(
			chunks.reduce((total, chunk) => total + chunk.length, 0),
		);
		let offset = 0;
		for (const chunk of chunks) {
			merged.set(chunk, offset);
			offset += chunk.length;
		}
		bytes = Array.from(merged);
	} else {
		bytes = Array.from(data);
	}
	await invoke("pf_fs_write_file", {
		path: String(path),
		data: bytes,
		baseDir: baseDir(options),
	});
}

export async function writeTextFile(
	path: string | URL,
	data: string,
	options?: AnyOptions,
): Promise<void> {
	await invoke("pf_fs_write_text_file", {
		path: String(path),
		content: data,
		baseDir: baseDir(options),
	});
}

export async function copyFile(
	fromPath: string | URL,
	toPath: string | URL,
	options?: AnyOptions,
): Promise<void> {
	await invoke("pf_fs_copy_file", {
		fromPath: String(fromPath),
		toPath: String(toPath),
		baseDir: baseDir(options),
	});
}

export async function remove(
	path: string | URL,
	options?: AnyOptions,
): Promise<void> {
	await invoke("pf_fs_remove", {
		path: String(path),
		baseDir: baseDir(options),
	});
}

export async function mkdir(
	path: string | URL,
	options?: AnyOptions,
): Promise<void> {
	await invoke("pf_fs_mkdir", {
		path: String(path),
		recursive: Boolean(options?.recursive),
		baseDir: baseDir(options),
	});
}

export async function exists(
	path: string | URL,
	options?: AnyOptions,
): Promise<boolean> {
	return invoke<boolean>("pf_fs_exists", {
		path: String(path),
		baseDir: baseDir(options),
	});
}

export async function stat(path: string | URL, options?: AnyOptions) {
	return invoke("pf_fs_stat", {
		path: String(path),
		baseDir: baseDir(options),
	});
}

export async function lstat(path: string | URL, options?: AnyOptions) {
	return invoke("pf_fs_stat", {
		path: String(path),
		baseDir: baseDir(options),
	});
}

export async function readDir(path: string | URL, options?: AnyOptions) {
	return invoke("pf_fs_read_dir", {
		path: String(path),
		baseDir: baseDir(options),
	});
}

export async function rename(
	oldPath: string | URL,
	newPath: string | URL,
	options?: AnyOptions,
): Promise<void> {
	await invoke("pf_fs_rename", {
		oldPath: String(oldPath),
		newPath: String(newPath),
		baseDir: baseDir(options),
	});
}

export async function truncate(
	path: string | URL,
	len?: number,
	options?: AnyOptions,
): Promise<void> {
	await invoke("pf_fs_truncate", {
		path: String(path),
		len: len ?? 0,
		baseDir: baseDir(options),
	});
}

export async function size(
	path: string | URL,
	options?: AnyOptions,
): Promise<number> {
	return invoke<number>("pf_fs_size", {
		path: String(path),
		baseDir: baseDir(options),
	});
}

export const BaseDirectory = { AppCache: 16 } as const;
