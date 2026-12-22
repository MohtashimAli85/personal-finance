"use client";

import { useEffect, useRef, useState } from "react";
import CategoryCombobox from "@/components/categories/category-combobox";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputNumber } from "@/components/ui/input-number";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { useQueryParams } from "@/hooks/use-query-params";
import { parseDateKey, toDateKey } from "@/lib/date";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

type Draft = {
	search: string;
	categoryId: string;
	from: string;
	to: string;
	status: string;
	amountMin: string;
	amountMax: string;
};

function draftFromParams(params: URLSearchParams): Draft {
	return {
		search: params.get("search") ?? "",
		categoryId: params.get("categoryId") ?? "",
		from: params.get("from") ?? "",
		to: params.get("to") ?? "",
		status: params.get("status") ?? "",
		amountMin: params.get("amountMin") ?? "",
		amountMax: params.get("amountMax") ?? "",
	};
}

function emptyDraft(): Draft {
	return {
		search: "",
		categoryId: "",
		from: "",
		to: "",
		status: "",
		amountMin: "",
		amountMax: "",
	};
}

export default function TransactionFilterSheet({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { searchParams, setParams } = useQueryParams();
	const [draft, setDraft] = useState<Draft>(() =>
		draftFromParams(searchParams),
	);
	const [prevOpen, setPrevOpen] = useState(open);
	if (open !== prevOpen) {
		setPrevOpen(open);
		if (open) setDraft(draftFromParams(searchParams));
	}
	const navigatingRef = useRef(false);
	useEffect(() => {
		if (open) navigatingRef.current = false;
	}, [open]);
	useBackClose(open, () => onOpenChange(false), {
		skipHistoryPop: () => navigatingRef.current,
	});

	const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
		setDraft((current) => ({ ...current, [key]: value }));

	const apply = () => {
		navigatingRef.current = true;
		setParams({
			search: draft.search.trim() || undefined,
			categoryId: draft.categoryId || undefined,
			from: draft.from || undefined,
			to: draft.to || undefined,
			status: draft.status || undefined,
			amountMin: draft.amountMin || undefined,
			amountMax: draft.amountMax || undefined,
			limit: undefined,
		});
		onOpenChange(false);
	};

	const clear = () => {
		navigatingRef.current = true;
		setDraft(emptyDraft());
		setParams({
			search: undefined,
			categoryId: undefined,
			draftCategoryId: undefined,
			from: undefined,
			to: undefined,
			status: undefined,
			amountMin: undefined,
			amountMax: undefined,
			limit: undefined,
		});
		onOpenChange(false);
	};

	const range = {
		from: draft.from ? parseDateKey(draft.from) : undefined,
		to: draft.to ? parseDateKey(draft.to) : undefined,
	};

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent className="max-h-[90svh] md:hidden">
				<DrawerHeader>
					<DrawerTitle>Filters</DrawerTitle>
					<DrawerDescription>
						Narrow transactions by text, category, date, status, or amount.
					</DrawerDescription>
				</DrawerHeader>
				<div className="min-h-0 overflow-y-auto px-4 pb-2">
					<FieldGroup className="gap-4">
						<Field>
							<FieldLabel htmlFor="tx-filter-search">Text</FieldLabel>
							<Input
								id="tx-filter-search"
								value={draft.search}
								onChange={(e) => set("search", e.target.value)}
								placeholder="Search notes, accounts, categories"
							/>
						</Field>
						<Field>
							<FieldLabel>Category</FieldLabel>
							<CategoryCombobox
								variant="default"
								value={draft.categoryId || undefined}
								onChange={(value) => set("categoryId", value)}
								showStartingBalances
							/>
						</Field>
						<Field>
							<FieldLabel>Status</FieldLabel>
							<Select
								value={draft.status || "all"}
								onValueChange={(v) =>
									set("status", v === "all" ? "" : (v ?? ""))
								}
							>
								<SelectTrigger className="w-full">
									<SelectValue placeholder="Any status" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">Any status</SelectItem>
									<SelectItem value="cleared">Cleared</SelectItem>
									<SelectItem value="pending">Pending</SelectItem>
								</SelectContent>
							</Select>
						</Field>
						<div className="grid grid-cols-2 gap-3">
							<Field>
								<FieldLabel htmlFor="tx-filter-min">Min amount</FieldLabel>
								<InputNumber
									id="tx-filter-min"
									value={draft.amountMin || undefined}
									onChange={(value) =>
										set("amountMin", value ? String(value) : "")
									}
									placeholder="0"
								/>
							</Field>
							<Field>
								<FieldLabel htmlFor="tx-filter-max">Max amount</FieldLabel>
								<InputNumber
									id="tx-filter-max"
									value={draft.amountMax || undefined}
									onChange={(value) =>
										set("amountMax", value ? String(value) : "")
									}
									placeholder="0"
								/>
							</Field>
						</div>
						<Field>
							<FieldLabel>Date range</FieldLabel>
							<div className="rounded-md border">
								<Calendar
									mode="range"
									selected={
										range.from
											? (range as { from: Date; to?: Date })
											: undefined
									}
									onSelect={(value) => {
										set("from", value?.from ? toDateKey(value.from) : "");
										set("to", value?.to ? toDateKey(value.to) : "");
									}}
									numberOfMonths={1}
								/>
							</div>
						</Field>
					</FieldGroup>
				</div>
				<DrawerFooter className="border-t pt-4">
					<Button className="h-11 min-h-11" onClick={apply}>
						Apply
					</Button>
					<Button variant="outline" className="h-11 min-h-11" onClick={clear}>
						Clear
					</Button>
				</DrawerFooter>
			</DrawerContent>
		</Drawer>
	);
}
