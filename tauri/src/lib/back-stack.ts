type BackEntry = {
	id: string;
	close: () => void;
};

const stack: BackEntry[] = [];
let ignorePop = 0;
let sentinelMode = false;
let sentinelSeq = 0;

export function setBackSentinelMode(enabled: boolean) {
	sentinelMode = enabled;
}

function pushSentinel() {
	sentinelSeq += 1;
	const token = `sentinel-${sentinelSeq}`;
	window.history.pushState({ __pfBack: token }, "", window.location.href);
	return token;
}

export function pushBackEntry(entry: BackEntry) {
	stack.push(entry);
	return () => {
		const index = stack.findIndex((item) => item.id === entry.id);
		if (index !== -1) stack.splice(index, 1);
	};
}

export function registerBackClose(
	id: string,
	close: () => void,
	options?: { skipHistoryPop?: boolean | (() => boolean) },
) {
	pushBackEntry({ id, close });
	const token = sentinelMode ? pushSentinel() : undefined;
	return () => {
		const index = stack.findIndex((item) => item.id === id);
		if (index === -1) return;
		stack.splice(index, 1);
		const skipPop =
			typeof options?.skipHistoryPop === "function"
				? options.skipHistoryPop()
				: options?.skipHistoryPop;
		const onOwnSentinel =
			token !== undefined &&
			(window.history.state as { __pfBack?: string } | null)?.__pfBack ===
				token;
		if (onOwnSentinel && !skipPop) {
			ignorePop += 1;
			window.history.back();
		}
	};
}

export function consumeIgnoredPop() {
	if (ignorePop > 0) {
		ignorePop -= 1;
		return true;
	}
	return false;
}

export function peekBackEntry() {
	return stack.at(-1);
}

export function popBackEntry() {
	return stack.pop();
}

export function hasBackEntries() {
	return stack.length > 0;
}

export function clearBackStack() {
	stack.length = 0;
	ignorePop = 0;
}
