export const SWIPE_COMMIT_THRESHOLD = 72;
export const SWIPE_MAX = 96;
export const SWIPE_DIRECTION_LOCK_PX = 8;

export type SwipeDirection = "horizontal" | "vertical" | null;

export function resolveSwipeDirection(
	dx: number,
	dy: number,
	locked: SwipeDirection,
	lockPx = SWIPE_DIRECTION_LOCK_PX,
): SwipeDirection {
	if (locked) return locked;
	if (Math.abs(dx) < lockPx && Math.abs(dy) < lockPx) return null;
	return Math.abs(dx) > Math.abs(dy) ? "horizontal" : "vertical";
}

export function clampSwipeOffset(dx: number, max = SWIPE_MAX) {
	return Math.max(-max, Math.min(max, dx));
}

export function shouldCommitSwipe(
	dx: number,
	threshold = SWIPE_COMMIT_THRESHOLD,
) {
	return Math.abs(dx) >= threshold;
}
