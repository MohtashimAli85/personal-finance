"use client";

import { useState } from "react";
import {
	renameBudgetCategory,
	setCategoryHidden,
	setCategoryRecurring,
} from "@/app/actions/budget/mutations";
import ConfirmDialog from "@/components/confirm-dialog";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputNumber } from "@/components/ui/input-number";
import { Label } from "@/components/ui/label";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { Switch } from "@/components/ui/switch";
import { useServerAction } from "@/hooks/use-server-action";
import { toastOnError } from "@/lib/action-result";
import { fromCents, toCents } from "@/lib/money";
import { cn } from "@/lib/tailwindcss/utils";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import BudgetMoveMoney from "./budget-move-money";
import DeleteCategoryDialog from "./delete-category-dialog";
import { useBudgetCategoryDrawer } from "./use-budget-category-drawer";
import { useCategoryCarryover } from "./use-category-carryover";
import { useDeleteCategory } from "./use-delete-category";

export default function BudgetCategoryDrawer({
	category,
	month,
	open,
	onOpenChange,
}: {
	category: BudgetCategoryRow | null;
	month: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	useBackClose(open, () => onOpenChange(false));
	const draft = useBudgetCategoryDrawer(category, month, open);
	const carryover = useCategoryCarryover(category?.id ?? "", month);
	const remove = useDeleteCategory(
		category ?? {
			id: "",
			name: "",
			group_id: "",
			hidden: false,
			budgeted: 0,
			spent: 0,
			balance: 0,
			carryover: false,
			in_use: false,
			recurring: 0,
		},
	);
	const [name, setName] = useState("");
	const [recurring, setRecurring] = useState("0");
	const [moveMoneyOpen, setMoveMoneyOpen] = useState(false);
	const [prevOpen, setPrevOpen] = useState(open);
	const [prevCategoryId, setPrevCategoryId] = useState(category?.id);
	const hideAction = useServerAction();

	if (open !== prevOpen || category?.id !== prevCategoryId) {
		setPrevOpen(open);
		setPrevCategoryId(category?.id);
		if (open && category) {
			setName(category.name);
			setRecurring(String(fromCents(category.recurring)));
			setMoveMoneyOpen(false);
		}
	}

	if (!category) return null;

	const save = () => {
		const actions: Promise<unknown>[] = [];
		const trimmedName = name.trim();
		if (trimmedName && trimmedName !== category.name) {
			actions.push(
				toastOnError(
					renameBudgetCategory({ categoryId: category.id, name: trimmedName }),
				),
			);
		}
		const nextRecurring = Number(recurring || 0);
		if (toCents(nextRecurring) !== category.recurring) {
			actions.push(
				toastOnError(
					setCategoryRecurring({
						categoryId: category.id,
						amount: nextRecurring,
					}),
				),
			);
		}
		void Promise.all(actions).then(() => {
			draft.save(() => onOpenChange(false));
		});
	};

	return (
		<>
			<ResponsiveSheet
				open={open}
				onOpenChange={onOpenChange}
				title={category.name}
				description="Edit this category budget and settings."
				contentClassName="md:max-w-md"
				footer={
					<Button
						className="h-11 min-h-11 w-full"
						onClick={save}
						disabled={draft.isPending}
					>
						Save
					</Button>
				}
			>
				<div className="space-y-5 py-1">
					<div className="space-y-2">
						<Label htmlFor="mobile-budget-amount">Budgeted amount</Label>
						<InputNumber
							id="mobile-budget-amount"
							value={draft.amount}
							onChange={draft.setAmount}
							className="h-12 min-h-12 text-lg font-semibold"
						/>
						<div className="grid grid-cols-2 gap-2">
							<Button
								type="button"
								variant="outline"
								className="h-11 min-h-11"
								onClick={() =>
									draft.setAmount(
										String(Math.max(0, Number(draft.amount || 0)) + 100),
									)
								}
							>
								+100
							</Button>
							<Button
								type="button"
								variant="outline"
								className="h-11 min-h-11"
								onClick={() =>
									draft.setAmount(
										String(Math.max(0, Number(draft.amount || 0)) + 500),
									)
								}
							>
								+500
							</Button>
							<Button
								type="button"
								variant="outline"
								className="h-11 min-h-11"
								disabled={!draft.suggestions}
								onClick={() =>
									draft.suggestions &&
									draft.setQuickAmount(draft.suggestions.lastMonth)
								}
							>
								Same as last month
							</Button>
							<Button
								type="button"
								variant="outline"
								className="h-11 min-h-11"
								disabled={!draft.suggestions}
								onClick={() =>
									draft.suggestions &&
									draft.setQuickAmount(draft.suggestions.avg3Months)
								}
							>
								Average of 3 months
							</Button>
						</div>
					</div>

					<div className="space-y-2">
						<div className="flex items-center justify-between gap-3">
							<div>
								<div className="text-sm font-medium">Available</div>
								<div className="text-xs text-muted-foreground">
									Current balance for this category
								</div>
							</div>
							<Money
								value={category.balance}
								className={cn(
									"font-semibold",
									category.balance > 0 && "text-positive",
									category.balance < 0 && "text-destructive",
									category.balance === 0 && "text-muted-foreground",
								)}
							/>
						</div>
						<Button
							type="button"
							variant="outline"
							className="h-11 min-h-11 w-full"
							onClick={() => setMoveMoneyOpen((v) => !v)}
						>
							{moveMoneyOpen ? "Hide move money" : "Move money"}
						</Button>
						{moveMoneyOpen && (
							<BudgetMoveMoney
								toId={category.id}
								month={month}
								onDone={() => onOpenChange(false)}
							/>
						)}
					</div>

					<div className="space-y-3 rounded-lg border p-3">
						<div className="text-sm font-medium">Target settings</div>
						<div className="space-y-2">
							<Label htmlFor="mobile-budget-recurring">
								Recurring amount (monthly)
							</Label>
							<InputNumber
								id="mobile-budget-recurring"
								value={recurring}
								onChange={setRecurring}
								className="h-11 min-h-11"
							/>
						</div>
						<label
							htmlFor="mobile-budget-carryover"
							className="flex min-h-11 items-center justify-between gap-3"
						>
							<div>
								<div className="text-sm font-medium">Rollover overspending</div>
								<div className="text-xs text-muted-foreground">
									Carry negative balance into next month
								</div>
							</div>
							<Switch
								id="mobile-budget-carryover"
								checked={category.carryover}
								disabled={carryover.isPending}
								onCheckedChange={(checked) => carryover.setCarryover(checked)}
							/>
						</label>
					</div>

					<div className="space-y-3 rounded-lg border p-3">
						<div className="text-sm font-medium">Category settings</div>
						<div className="space-y-2">
							<Label htmlFor="mobile-budget-name">Name</Label>
							<Input
								id="mobile-budget-name"
								value={name}
								onChange={(e) => setName(e.target.value)}
								className="h-11 min-h-11"
							/>
						</div>
						<div className="grid grid-cols-2 gap-2">
							<Button
								type="button"
								variant="outline"
								className="h-11 min-h-11"
								disabled={hideAction.isPending}
								onClick={() =>
									hideAction.run(
										() =>
											setCategoryHidden({
												categoryId: category.id,
												hidden: !category.hidden,
											}),
										() => onOpenChange(false),
									)
								}
							>
								{category.hidden ? "Unhide" : "Hide"}
							</Button>
							<Button
								type="button"
								variant="destructive"
								className="h-11 min-h-11"
								disabled={remove.isPending}
								onClick={remove.requestDelete}
							>
								Delete
							</Button>
						</div>
					</div>
				</div>
			</ResponsiveSheet>

			<DeleteCategoryDialog
				category={category}
				open={remove.open}
				onOpenChange={remove.setOpen}
				transferToId={remove.transferToId}
				onTransferToChange={remove.setTransferToId}
				onConfirm={() => {
					remove.confirmDelete();
					onOpenChange(false);
				}}
				isPending={remove.isPending}
			/>
			<ConfirmDialog
				open={remove.confirming}
				onOpenChange={remove.setConfirming}
				title={`Delete ${category.name}?`}
				description="Nothing has been budgeted to or spent from this category, so no money moves."
				onConfirm={() => {
					remove.confirmUnused();
					onOpenChange(false);
				}}
			/>
		</>
	);
}
