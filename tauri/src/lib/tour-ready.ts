import type { DriveStep } from "driver.js";

function isStepPresent(step: DriveStep | undefined) {
	const element = step?.element;
	return (
		!element ||
		(typeof element === "string" && document.querySelector(element) !== null)
	);
}

export function isTourReady(steps: DriveStep[]) {
	if (document.querySelector('[role="dialog"]')) return false;
	return isStepPresent(steps[0]);
}

export function presentSteps(steps: DriveStep[]) {
	return steps.filter(isStepPresent);
}
