import type { ReactNode } from "react";
import {
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";

export default function EntryLayout({
	title,
	description,
	children,
	footer,
}: {
	title: string;
	description: string;
	children: ReactNode;
	footer: ReactNode;
}) {
	return (
		<>
			<DrawerHeader className="px-5 pt-4 pb-0">
				<DrawerTitle className="text-base font-semibold">{title}</DrawerTitle>
				<DrawerDescription className="sr-only">{description}</DrawerDescription>
			</DrawerHeader>
			<div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
				{children}
			</div>
			<DrawerFooter className="gap-1 px-5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
				{footer}
			</DrawerFooter>
		</>
	);
}
