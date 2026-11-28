"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import { useQueryParams } from "@/hooks/use-query-params";
import { cn } from "@/lib/tailwindcss/utils";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

const OPTIONS = [
	{ sort: "date", dir: "desc", label: "Date (newest first)" },
	{ sort: "date", dir: "asc", label: "Date (oldest first)" },
	{ sort: "payment", dir: "desc", label: "Payment (high to low)" },
	{ sort: "payment", dir: "asc", label: "Payment (low to high)" },
	{ sort: "deposit", dir: "desc", label: "Deposit (high to low)" },
	{ sort: "deposit", dir: "asc", label: "Deposit (low to high)" },
] as const;

export default function TransactionSortSheet({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { searchParams, setParams } = useQueryParams();
	const currentSort = searchParams.get("sort") ?? "date";
	const currentDir = searchParams.get("dir") ?? "desc";
	const navigatingRef = useRef(false);
	useEffect(() => {
		if (open) navigatingRef.current = false;
	}, [open]);
	useBackClose(open, () => onOpenChange(false), {
		skipHistoryPop: () => navigatingRef.current,
	});

	const apply = (sort: string, dir: string) => {
		const isDefault = sort === "date" && dir === "desc";
		navigatingRef.current = true;
		setParams({
			sort: isDefault ? undefined : sort,
			dir: isDefault ? undefined : dir,
			limit: undefined,
		});
		onOpenChange(false);
	};

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent className="max-h-[85svh] md:hidden">
				<DrawerHeader>
					<DrawerTitle>Sort</DrawerTitle>
					<DrawerDescription>
						Choose how transactions are ordered.
					</DrawerDescription>
				</DrawerHeader>
				<div className="flex flex-col gap-1 px-4 pb-2">
					{OPTIONS.map((option) => {
						const active =
							option.sort === currentSort && option.dir === currentDir;
						return (
							<Button
								key={`${option.sort}-${option.dir}`}
								variant={active ? "secondary" : "ghost"}
								className={cn(
									"h-11 min-h-11 justify-start",
									active && "font-medium",
								)}
								onClick={() => apply(option.sort, option.dir)}
							>
								{option.label}
							</Button>
						);
					})}
				</div>
				<DrawerFooter>
					<Button
						variant="outline"
						className="h-11 min-h-11"
						onClick={() => onOpenChange(false)}
					>
						Close
					</Button>
				</DrawerFooter>
			</DrawerContent>
		</Drawer>
	);
}
