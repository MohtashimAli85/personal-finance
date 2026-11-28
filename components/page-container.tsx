import { cn } from "@/lib/tailwindcss/utils";

export default function PageContainer({
	className,
	children,
}: {
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<div className="-mx-3 -mb-4 min-h-0 flex-1 overflow-visible px-3 pb-4 md:-mx-4 md:px-4 md:overflow-y-auto">
			<div
				className={cn("mx-auto flex w-full flex-col gap-3 md:gap-6", className)}
			>
				{children}
			</div>
		</div>
	);
}
