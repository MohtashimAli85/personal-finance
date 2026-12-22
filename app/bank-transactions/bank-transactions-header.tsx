import { TourHelpButton } from "@/components/tour/tour-help-button";

export default function BankTransactionsHeader({
	title,
	mobileTitle,
	description,
	figures,
	children,
}: {
	title: string;
	mobileTitle: string;
	description: string;
	figures: React.ReactNode;
	children: React.ReactNode;
}) {
	return (
		<header className="flex flex-col gap-1">
			<div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 max-md:flex-nowrap max-md:gap-2">
				<div className="flex min-w-0 items-center gap-1">
					<h1 className="min-w-0 truncate font-display text-lg font-semibold tracking-tight md:text-xl">
						<span className="md:hidden">{mobileTitle}</span>
						<span className="max-md:hidden">{title}</span>
					</h1>
					<TourHelpButton />
				</div>
				<div className="flex shrink-0 items-center gap-2">{children}</div>
			</div>
			<div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
				<p className="text-muted-foreground">{description}</p>
				<dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1 max-md:hidden">
					{figures}
				</dl>
			</div>
		</header>
	);
}
