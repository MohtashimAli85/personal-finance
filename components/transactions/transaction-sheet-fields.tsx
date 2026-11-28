"use client";

import { useState } from "react";
import AccountCombobox from "@/components/accounts/account-combobox";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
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
import { useStore } from "@/context/store-context";
import { formateDate, parseDateKey, toDateKey } from "@/lib/date";
import TransactionCategorySheet from "./transaction-category-sheet";
import { useIsOffBudget } from "./use-is-off-budget";

type InputNumberProps = React.ComponentProps<typeof InputNumber>;

export default function TransactionSheetFields({
	date,
	onDateChange,
	account,
	category,
	notes,
	payment,
	deposit,
	status,
	resetKeys,
}: {
	date: string;
	onDateChange: (date: string) => void;
	account?: {
		value?: string;
		label?: string;
		onChange: (value: string) => void;
	};
	category: {
		accountId?: string | null;
		value?: string;
		label?: string;
		onChange: (value: string) => void;
	};
	notes: React.ComponentProps<typeof Input>;
	payment: InputNumberProps;
	deposit: InputNumberProps;
	status?: {
		value: "pending" | "cleared";
		onChange: (value: "pending" | "cleared") => void;
	};
	resetKeys?: { notes: string; payment: string; deposit: string };
}) {
	const [categoryOpen, setCategoryOpen] = useState(false);
	const [showCalendar, setShowCalendar] = useState(false);
	const offBudget = useIsOffBudget(category.accountId);
	const groups = useStore((s) => s.groupedCategories);
	const categoryLabel =
		category.label ??
		groups.flatMap((g) => g.categories).find((c) => c.id === category.value)
			?.name;

	return (
		<FieldGroup className="gap-4">
			<Field>
				<FieldLabel>Date</FieldLabel>
				<Button
					type="button"
					variant="outline"
					className="h-11 min-h-11 w-full justify-start font-normal"
					onClick={() => setShowCalendar((v) => !v)}
				>
					{date ? formateDate(date) : "Pick a date"}
				</Button>
				{showCalendar && (
					<div className="rounded-md border">
						<Calendar
							mode="single"
							selected={parseDateKey(toDateKey(date))}
							onSelect={(value) => {
								if (!value) return;
								onDateChange(toDateKey(value));
								setShowCalendar(false);
							}}
							required
						/>
					</div>
				)}
			</Field>
			{account && (
				<Field>
					<FieldLabel>Account</FieldLabel>
					<AccountCombobox
						value={account.value}
						label={account.label}
						onChange={account.onChange}
					/>
				</Field>
			)}
			<Field>
				<FieldLabel htmlFor="transaction-notes">Notes</FieldLabel>
				<Input
					key={resetKeys?.notes}
					id="transaction-notes"
					className="h-11 min-h-11"
					placeholder="Notes"
					{...notes}
				/>
			</Field>
			<Field>
				<FieldLabel>Category</FieldLabel>
				{offBudget ? (
					<div className="flex h-11 min-h-11 items-center px-1 text-sm italic text-muted-foreground">
						Off budget
					</div>
				) : (
					<>
						<Button
							type="button"
							variant="outline"
							className="h-11 min-h-11 w-full justify-start font-normal"
							onClick={() => setCategoryOpen(true)}
						>
							{categoryLabel || "Select a category"}
						</Button>
						<TransactionCategorySheet
							open={categoryOpen}
							onOpenChange={setCategoryOpen}
							value={category.value}
							onChange={category.onChange}
						/>
					</>
				)}
			</Field>
			<div className="grid grid-cols-2 gap-3">
				<Field>
					<FieldLabel htmlFor="transaction-payment">Payment</FieldLabel>
					<InputNumber
						key={resetKeys?.payment}
						id="transaction-payment"
						className="h-12 min-h-12 text-lg"
						placeholder="0"
						{...payment}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor="transaction-deposit">Deposit</FieldLabel>
					<InputNumber
						key={resetKeys?.deposit}
						id="transaction-deposit"
						className="h-12 min-h-12 text-lg"
						placeholder="0"
						{...deposit}
					/>
				</Field>
			</div>
			{status && (
				<Field>
					<FieldLabel>Status</FieldLabel>
					<Select
						value={status.value}
						onValueChange={(v) => {
							if (v === "pending" || v === "cleared") status.onChange(v);
						}}
					>
						<SelectTrigger className="h-11 min-h-11 w-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="cleared">Cleared</SelectItem>
							<SelectItem value="pending">Pending</SelectItem>
						</SelectContent>
					</Select>
				</Field>
			)}
		</FieldGroup>
	);
}
