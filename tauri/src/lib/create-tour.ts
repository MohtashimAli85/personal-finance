import "../tour.css";
import { type Driver, driver } from "driver.js";
import type { RegionExamples } from "@/lib/region";
import { markTourSeen } from "@/lib/tours/seen";
import type { TourDefinition } from "@/lib/tours/types";
import { bankSource } from "./platform";
import { presentSteps } from "./tour-ready";

const prefersReducedMotion = () =>
	window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function createTour(
	tour: TourDefinition,
	examples: RegionExamples,
	onDestroyed: () => void,
): Driver {
	return driver({
		steps: presentSteps(tour.steps(examples, bankSource())),
		animate: !prefersReducedMotion(),
		popoverClass: "pf-tour",
		showProgress: true,
		progressText: "{{current}} of {{total}}",
		nextBtnText: "Next",
		prevBtnText: "Back",
		doneBtnText: "Got it",
		allowClose: true,
		overlayClickBehavior: "nextStep",
		disableActiveInteraction: true,
		skipMissingElement: true,
		stagePadding: 6,
		stageRadius: 12,
		onDestroyed: () => {
			markTourSeen(tour.id);
			onDestroyed();
		},
	});
}
