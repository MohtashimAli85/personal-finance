import { useSyncExternalStore } from "react";

type DockState = {
	open: boolean;
	bankMessage: boolean;
	sharedText: string | null;
};

let state: DockState = { open: false, bankMessage: false, sharedText: null };
const listeners = new Set<() => void>();

function update(next: Partial<DockState>) {
	state = { ...state, ...next };
	for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export const quickAddDock = {
	openTyped: () =>
		update({ open: true, bankMessage: state.sharedText !== null }),
	openBankMessage: (text: string | null = null) =>
		update({ open: true, bankMessage: true, sharedText: text }),
	openSharedMessage: () => update({ open: true, bankMessage: true }),
	receiveShared: (text: string) => update({ sharedText: text }),
	consumeShared: () => update({ sharedText: null }),
	setOpen: (open: boolean) =>
		update(open ? { open: true } : { open: false, bankMessage: false }),
};

export function useQuickAddDock() {
	return useSyncExternalStore(subscribe, () => state);
}
