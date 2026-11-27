function unavailable(name: string): never {
	throw new Error(`${name}() is not available in the Tauri app`);
}

export function cookies(): never {
	unavailable("cookies");
}

export function headers(): never {
	unavailable("headers");
}
