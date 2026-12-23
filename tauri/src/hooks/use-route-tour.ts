import type { Driver } from "driver.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useStore } from "@/context/store-context";
import { useHasAccounts } from "@/hooks/use-has-accounts";
import { useIsMobile } from "@/hooks/use-mobile";
import { REGION_EXAMPLES } from "@/lib/region";
import { findTour } from "@/lib/tours";
import { isTourSeen } from "@/lib/tours/seen";
import { bankSource } from "../lib/platform";
import { useQuickAddDock } from "../lib/quick-add-dock";
import { isTourReady } from "../lib/tour-ready";

const AUTO_START_DELAY_MS = 600;

export function useRouteTour() {
	const { pathname } = useLocation();
	const isMobile = useIsMobile();
	const { region, onboardingDone } = useStore((state) => state.region);
	const hasAccounts = useHasAccounts();
	const { open: dockOpen } = useQuickAddDock();
	const tour = findTour(pathname);
	const available =
		!!tour &&
		isMobile &&
		onboardingDone &&
		(!tour.requiresAccount || hasAccounts);
	const examples = REGION_EXAMPLES[region ?? "pk"];
	const [active, setActive] = useState(false);
	const driverRef = useRef<Driver | null>(null);
	const startRunRef = useRef(0);

	const stop = useCallback(() => {
		startRunRef.current += 1;
		driverRef.current?.destroy();
	}, []);

	const start = useCallback(() => {
		if (!tour) return;
		const run = ++startRunRef.current;
		driverRef.current?.destroy();
		void import("../lib/create-tour").then(({ createTour }) => {
			if (run !== startRunRef.current) return;
			const instance = createTour(tour, examples, () => {
				if (driverRef.current === instance) driverRef.current = null;
				setActive(false);
			});
			driverRef.current = instance;
			setActive(true);
			instance.drive();
		});
	}, [tour, examples]);

	useEffect(() => {
		if (!available || dockOpen || !tour || isTourSeen(tour.id)) return stop;
		const timer = setTimeout(() => {
			if (isTourReady(tour.steps(examples, bankSource()))) start();
		}, AUTO_START_DELAY_MS);
		return () => {
			clearTimeout(timer);
			stop();
		};
	}, [available, dockOpen, tour, examples, start, stop]);

	return { available, active, start, stop };
}
