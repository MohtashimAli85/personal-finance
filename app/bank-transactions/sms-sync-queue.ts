let tail: Promise<unknown> = Promise.resolve();
let queued = 0;

export const isSmsSyncRunning = () => queued > 0;

export function queueSmsSync<T>(task: () => Promise<T>): Promise<T> {
	queued += 1;
	const run = tail.then(task);
	tail = run
		.catch(() => undefined)
		.finally(() => {
			queued -= 1;
		});
	return run;
}
