"use client";

import { useCallback, useRef, useState } from "react";
import {
	clampSwipeOffset,
	resolveSwipeDirection,
	type SwipeDirection,
	shouldCommitSwipe,
} from "@/lib/swipe-row";

type UseSwipeRowOptions = {
	onSwipeLeft?: () => void;
	onSwipeRight?: () => void;
	enabled?: boolean;
};

export function useSwipeRow({
	onSwipeLeft,
	onSwipeRight,
	enabled = true,
}: UseSwipeRowOptions) {
	const [offset, setOffset] = useState(0);
	const startX = useRef(0);
	const startY = useRef(0);
	const direction = useRef<SwipeDirection>(null);
	const dragging = useRef(false);
	const pointerId = useRef<number | null>(null);

	const reset = useCallback(() => {
		setOffset(0);
		direction.current = null;
		dragging.current = false;
		pointerId.current = null;
	}, []);

	const onPointerDown = useCallback(
		(event: React.PointerEvent<HTMLElement>) => {
			if (!enabled || event.button !== 0) return;
			startX.current = event.clientX;
			startY.current = event.clientY;
			direction.current = null;
			dragging.current = true;
			pointerId.current = event.pointerId;
		},
		[enabled],
	);

	const finish = useCallback(
		(dx: number) => {
			if (shouldCommitSwipe(dx)) {
				if (dx < 0) onSwipeLeft?.();
				if (dx > 0) onSwipeRight?.();
			}
			reset();
		},
		[onSwipeLeft, onSwipeRight, reset],
	);

	const onPointerMove = useCallback(
		(event: React.PointerEvent<HTMLElement>) => {
			if (!dragging.current || pointerId.current !== event.pointerId) return;
			const dx = event.clientX - startX.current;
			const dy = event.clientY - startY.current;
			const nextDirection = resolveSwipeDirection(dx, dy, direction.current);
			direction.current = nextDirection;
			if (nextDirection === "vertical") {
				reset();
				return;
			}
			if (nextDirection === "horizontal") {
				event.currentTarget.setPointerCapture(event.pointerId);
				setOffset(clampSwipeOffset(dx));
			}
		},
		[reset],
	);

	const onPointerUp = useCallback(
		(event: React.PointerEvent<HTMLElement>) => {
			if (!dragging.current || pointerId.current !== event.pointerId) return;
			if (direction.current === "horizontal") {
				finish(clampSwipeOffset(event.clientX - startX.current));
				return;
			}
			reset();
		},
		[finish, reset],
	);

	const onPointerCancel = useCallback(() => {
		reset();
	}, [reset]);

	return {
		offset,
		swipeHandlers: {
			onPointerDown,
			onPointerMove,
			onPointerUp,
			onPointerCancel,
		},
	};
}
