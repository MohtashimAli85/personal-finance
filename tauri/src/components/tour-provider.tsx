import type { ReactNode } from "react";
import { TourContext } from "@/components/tour/tour-context";
import { useBackClose } from "../hooks/use-back-close";
import { useRouteTour } from "../hooks/use-route-tour";

export function TourProvider({ children }: { children: ReactNode }) {
	const tour = useRouteTour();
	useBackClose(tour.active, tour.stop);
	return (
		<TourContext.Provider
			value={{ available: tour.available, start: tour.start }}
		>
			{children}
		</TourContext.Provider>
	);
}
