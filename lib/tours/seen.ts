import type { TourId } from "./types";

const PREFIX = "pf:tour:";

export const tourSeenKey = (id: TourId) => `${PREFIX}${id}:v1`;

export const isTourSeen = (id: TourId) =>
	localStorage.getItem(tourSeenKey(id)) !== null;

export const markTourSeen = (id: TourId) =>
	localStorage.setItem(tourSeenKey(id), "1");

export function resetTours() {
	for (const key of Object.keys(localStorage)) {
		if (key.startsWith(PREFIX)) localStorage.removeItem(key);
	}
}
