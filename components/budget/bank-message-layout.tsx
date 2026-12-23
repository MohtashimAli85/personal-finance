import type { ReactNode } from "react";
import {
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";

export default function BankMessageLayout({
	title,
	children,
	footer,
}: {
	title: string;
	children: ReactNode;
	footer: ReactNode;
}) {
	return (
		<>
			<DrawerHeader className="pt-3 pb-2">
				<DrawerTitle className="text-lg">{title}</DrawerTitle>
				<DrawerDescription className="sr-only">
					Add a transaction from a bank message
				</DrawerDescription>
			</DrawerHeader>
			<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-3">
				{children}
			</div>
			<DrawerFooter className="border-t pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
				{footer}
			</DrawerFooter>
		</>
	);
}
