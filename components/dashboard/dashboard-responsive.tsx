"use client";

import type { ReactNode } from "react";
import { useIsMobile } from "@/hooks/use-mobile";

export default function DashboardResponsive({
	desktop,
	mobile,
}: {
	desktop: ReactNode;
	mobile: ReactNode;
}) {
	const isMobile = useIsMobile();
	return isMobile ? mobile : desktop;
}
