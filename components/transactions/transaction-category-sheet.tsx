"use client";

import { useMemo, useState } from "react";
import CategoryIcon from "@/components/category-icon";
import { Button } from "@/components/ui/button";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useStore } from "@/context/store-context";
import { categoryTone } from "@/lib/category-visual";
import { withoutStartingBalances } from "@/lib/starting-balance";
import { cn } from "@/lib/tailwindcss/utils";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

export default function TransactionCategorySheet({
	open,
	onOpenChange,
	value,
	onChange,
	expenseOnly = false,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	value?: string;
	onChange: (value: string) => void;
	expenseOnly?: boolean;
}) {
	const groups = useStore((s) => s.groupedCategories);
	const [search, setSearch] = useState("");
	const [prevOpen, setPrevOpen] = useState(open);
	if (open !== prevOpen) {
		setPrevOpen(open);
		if (open) setSearch("");
	}
	useBackClose(open, () => onOpenChange(false));

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		return withoutStartingBalances(groups, value)
			.filter((group) => !(expenseOnly && group.is_income))
			.map((group) => ({
				...group,
				categories: group.categories.filter(
					(category) => !q || category.name.toLowerCase().includes(q),
				),
			}))
			.filter((group) => group.categories.length > 0);
	}, [groups, search, value, expenseOnly]);

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent
				className="max-h-[85svh] md:hidden"
				onOpenAutoFocus={(e) => e.preventDefault()}
			>
				<DrawerHeader>
					<DrawerTitle>Category</DrawerTitle>
					<DrawerDescription>
						Choose a category for this transaction.
					</DrawerDescription>
				</DrawerHeader>
				<div className="px-4 pb-2">
					<Input
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Search categories"
						aria-label="Search categories"
					/>
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
					<div className="flex flex-col gap-3">
						{filtered.map((group) => (
							<div key={group.id} className="flex flex-col gap-1">
								<div className="px-1 text-xs font-medium text-muted-foreground">
									{group.name}
								</div>
								{group.categories.map((category) => (
									<Button
										key={category.id}
										variant={value === category.id ? "secondary" : "ghost"}
										className={cn(
											"h-14 min-h-14 justify-start gap-3 px-2",
											value === category.id && "font-medium",
										)}
										onClick={() => {
											onChange(category.id);
											onOpenChange(false);
										}}
									>
										<CategoryIcon
											tone={categoryTone(group, category.name)}
											name={category.name}
										/>
										<span className="truncate">{category.name}</span>
									</Button>
								))}
							</div>
						))}
						{filtered.length === 0 && (
							<div className="px-1 py-6 text-sm text-muted-foreground">
								No categories found.
							</div>
						)}
					</div>
				</div>
			</DrawerContent>
		</Drawer>
	);
}
