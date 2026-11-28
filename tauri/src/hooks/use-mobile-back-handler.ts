import { useEffect } from "react";
import { useNavigate } from "react-router";
import {
	clearBackStack,
	consumeIgnoredPop,
	peekBackEntry,
	popBackEntry,
	pushBackEntry,
	setBackSentinelMode,
} from "../lib/back-stack";

type BackHandlerOptions = {
	getPathname: () => string;
	navigateBack: () => void;
	exitApp: () => void;
	pushSentinel?: () => void;
	backHistory?: () => void;
};

export function createMobileBackHandler(options: BackHandlerOptions) {
	let ignorePop = 0;
	const pushSentinel =
		options.pushSentinel ??
		(() => {
			window.history.pushState({ __pfBack: true }, "", window.location.href);
		});
	const backHistory =
		options.backHistory ??
		(() => {
			window.history.back();
		});

	const register = (id: string, close: () => void) => {
		pushBackEntry({ id, close });
		pushSentinel();
		return () => {
			const top = peekBackEntry();
			if (top?.id === id) {
				popBackEntry();
				ignorePop += 1;
				backHistory();
				return;
			}
			const index = [id].indexOf(id);
			if (index !== -1) {
				const unregister = pushBackEntry({ id, close });
				unregister();
			}
		};
	};

	const handlePopState = () => {
		if (ignorePop > 0) {
			ignorePop -= 1;
			return "ignored";
		}
		const entry = popBackEntry();
		if (entry) {
			entry.close();
			return "closed";
		}
		return "none";
	};

	const handleTauriBack = () => {
		const entry = popBackEntry();
		if (entry) {
			entry.close();
			return "closed";
		}
		if (options.getPathname() !== "/") {
			options.navigateBack();
			return "navigated";
		}
		options.exitApp();
		return "exit";
	};

	return { register, handlePopState, handleTauriBack };
}

function isRootPath(pathname: string) {
	return pathname === "/";
}

export function useMobileBackHandler() {
	const navigate = useNavigate();

	useEffect(() => {
		let disposed = false;
		let unlisten: (() => void) | undefined;
		let usePopState = true;

		void import("@tauri-apps/api/app")
			.then(({ onBackButtonPress, exit }) => {
				if (disposed) return;
				return onBackButtonPress(() => {
					const entry = popBackEntry();
					if (entry) {
						entry.close();
						return;
					}
					if (!isRootPath(window.location.pathname)) {
						navigate(-1);
						return;
					}
					void exit();
				}).then((listener) => {
					if (disposed) {
						void listener.unregister();
						return;
					}
					usePopState = false;
					setBackSentinelMode(false);
					unlisten = () => void listener.unregister();
				});
			})
			.catch(() => {});

		setBackSentinelMode(true);
		const onPopState = () => {
			if (!usePopState) return;
			if (consumeIgnoredPop()) return;
			const entry = popBackEntry();
			if (entry) {
				entry.close();
			}
		};
		window.addEventListener("popstate", onPopState);

		return () => {
			disposed = true;
			unlisten?.();
			window.removeEventListener("popstate", onPopState);
			setBackSentinelMode(false);
			clearBackStack();
		};
	}, [navigate]);
}
