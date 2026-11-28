"use client";

import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";

export default function SidebarOpenButton() {
	const { state, isMobile } = useSidebar();
	if (isMobile) return null;
	if (state === "expanded") return null;

	return (
		<SidebarTrigger
			data-sidebar-peek
			aria-label="Open sidebar"
			className="titlebar:ml-18"
		/>
	);
}
