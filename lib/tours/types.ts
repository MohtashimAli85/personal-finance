import type { DriveStep } from "driver.js";
import type { BankSource } from "@/app/bank-transactions/source-copy";
import type { RegionExamples } from "@/lib/region";

export const TOUR_IDS = [
	"dashboard",
	"budget",
	"transactions",
	"bank-transactions",
	"goals",
	"chat",
	"more",
] as const;

export type TourId = (typeof TOUR_IDS)[number];

export type TourDefinition = {
	id: TourId;
	matches: (pathname: string) => boolean;
	requiresAccount?: boolean;
	steps: (examples: RegionExamples, source: BankSource) => DriveStep[];
};
