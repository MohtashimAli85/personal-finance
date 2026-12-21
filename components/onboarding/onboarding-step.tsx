import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import {
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";

export default function OnboardingStep({
	icon: Icon,
	title,
	description,
	children,
}: {
	icon: LucideIcon;
	title: string;
	description: string;
	children: ReactNode;
}) {
	return (
		<div className="my-auto flex flex-col gap-8 md:gap-6">
			<div className="flex flex-col gap-5">
				<div className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
					<Icon className="size-8" />
				</div>
				<DialogHeader>
					<DialogTitle className="text-3xl leading-tight font-semibold">
						{title}
					</DialogTitle>
					<DialogDescription className="text-base">
						{description}
					</DialogDescription>
				</DialogHeader>
			</div>
			{children}
		</div>
	);
}
