import { describe, expect, it } from "vitest";
import {
	clampSwipeOffset,
	resolveSwipeDirection,
	SWIPE_COMMIT_THRESHOLD,
	SWIPE_MAX,
	shouldCommitSwipe,
} from "@/lib/swipe-row";

describe("resolveSwipeDirection", () => {
	it("locks to horizontal when horizontal movement dominates", () => {
		expect(resolveSwipeDirection(12, 3, null)).toBe("horizontal");
	});

	it("locks to vertical when vertical movement dominates", () => {
		expect(resolveSwipeDirection(3, 12, null)).toBe("vertical");
	});

	it("stays unlocked below the lock threshold", () => {
		expect(resolveSwipeDirection(4, 4, null)).toBeNull();
	});

	it("keeps an existing lock", () => {
		expect(resolveSwipeDirection(1, 20, "horizontal")).toBe("horizontal");
		expect(resolveSwipeDirection(20, 1, "vertical")).toBe("vertical");
	});
});

describe("clampSwipeOffset", () => {
	it("clamps to the max swipe distance", () => {
		expect(clampSwipeOffset(200)).toBe(SWIPE_MAX);
		expect(clampSwipeOffset(-200)).toBe(-SWIPE_MAX);
		expect(clampSwipeOffset(30)).toBe(30);
	});
});

describe("shouldCommitSwipe", () => {
	it("commits at or beyond the threshold", () => {
		expect(shouldCommitSwipe(SWIPE_COMMIT_THRESHOLD)).toBe(true);
		expect(shouldCommitSwipe(-SWIPE_COMMIT_THRESHOLD)).toBe(true);
		expect(shouldCommitSwipe(SWIPE_COMMIT_THRESHOLD - 1)).toBe(false);
	});
});
