"use client";

import { CircleHelp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTourContext } from "./tour-context";

export function TourHelpButton() {
	const tour = useTourContext();
	if (!tour?.available) return null;
	return (
		<Button
			variant="ghost"
			size="icon"
			className="size-11"
			aria-label="Show me around this screen"
			onClick={tour.start}
		>
			<CircleHelp className="size-5" />
		</Button>
	);
}
