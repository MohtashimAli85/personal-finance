"use client";

import { createContext, useContext } from "react";

export const TourContext = createContext<{
	available: boolean;
	start: () => void;
} | null>(null);

export function useTourContext() {
	return useContext(TourContext);
}
