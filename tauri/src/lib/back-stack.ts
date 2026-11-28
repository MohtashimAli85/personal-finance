type BackEntry = {
	id: string;
	close: () => void;
};

const stack: BackEntry[] = [];
let ignorePop = 0;
let sentinelMode = false;

export function setBackSentinelMode(enabled: boolean) {
	sentinelMode = enabled;
}

function pushSentinel() {
	window.history.pushState(
		{ __pfBack: stack.length },
		"",
		window.location.href,
	);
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
	if (sentinelMode) pushSentinel();
	return () => {
		const index = stack.findIndex((item) => item.id === id);
		if (index === -1) return;
		stack.splice(index, 1);
		const skipPop =
			typeof options?.skipHistoryPop === "function"
				? options.skipHistoryPop()
				: options?.skipHistoryPop;
		if (sentinelMode && !skipPop) {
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
