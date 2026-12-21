"use client";

import { ChevronDown } from "lucide-react";
import type { UseFormReturn } from "react-hook-form";
import { Controller } from "react-hook-form";
import { Button } from "@/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputNumber } from "@/components/ui/input-number";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { GoalInput, GoalValues } from "@/lib/goal-schema";
import { formatMoney, toCents } from "@/lib/money";
import { GoalMonthPicker } from "./goal-month-picker";
import { NEW_CATEGORY } from "./use-goal-form";

export interface LinkableCategory {
	id: string;
	name: string;
	groupName: string;
}

export function GoalFormFields({
	form,
	isEdit,
	linkableCategories,
	showMore,
	onShowMoreChange,
	formError,
	monthlyHint,
}: {
	form: UseFormReturn<GoalInput, unknown, GoalValues>;
	isEdit: boolean;
	linkableCategories: LinkableCategory[];
	showMore: boolean;
	onShowMoreChange: (open: boolean) => void;
	formError: string | null;
	monthlyHint: string | null;
}) {
	const amountPlaceholder = formatMoney(toCents(250000));

	return (
		<FieldGroup>
			<Controller
				name="name"
				control={form.control}
				render={({ field, fieldState }) => (
					<Field data-invalid={fieldState.invalid}>
						<FieldLabel>Name</FieldLabel>
						<Input
							{...field}
							placeholder="New laptop"
							aria-invalid={fieldState.invalid}
						/>
						<FieldError>{fieldState.error?.message}</FieldError>
					</Field>
				)}
			/>
			<div className="grid grid-cols-2 gap-4">
				<Controller
					name="targetAmount"
					control={form.control}
					render={({ field, fieldState }) => (
						<Field data-invalid={fieldState.invalid}>
							<FieldLabel>Target amount</FieldLabel>
							<InputNumber
								{...field}
								value={String(field.value ?? "")}
								placeholder={amountPlaceholder}
								aria-invalid={fieldState.invalid}
							/>
							<FieldError>{fieldState.error?.message}</FieldError>
						</Field>
					)}
				/>
				<Controller
					name="targetMonth"
					control={form.control}
					render={({ field, fieldState }) => (
						<Field data-invalid={fieldState.invalid}>
							<FieldLabel>Target month</FieldLabel>
							<GoalMonthPicker
								value={field.value ?? ""}
								onChange={field.onChange}
								invalid={fieldState.invalid}
							/>
							<FieldError>{fieldState.error?.message}</FieldError>
						</Field>
					)}
				/>
			</div>
			{monthlyHint && (
				<p className="-mt-2 text-sm text-muted-foreground">{monthlyHint}</p>
			)}
			{!isEdit && linkableCategories.length > 0 && (
				<Collapsible open={showMore} onOpenChange={onShowMoreChange}>
					<CollapsibleTrigger asChild>
						<Button
							type="button"
							variant="ghost"
							className="w-full justify-between"
						>
							More options
							<ChevronDown
								className={
									showMore
										? "rotate-180 transition-transform"
										: "transition-transform"
								}
							/>
						</Button>
					</CollapsibleTrigger>
					<CollapsibleContent className="pt-4">
						<Controller
							name="categoryId"
							control={form.control}
							render={({ field }) => (
								<Field>
									<FieldLabel>Budget category</FieldLabel>
									<Select value={field.value} onValueChange={field.onChange}>
										<SelectTrigger className="w-full">
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value={NEW_CATEGORY}>
												Create a new category
											</SelectItem>
											{linkableCategories.map((category) => (
												<SelectItem key={category.id} value={category.id}>
													{category.groupName} / {category.name}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									<FieldDescription>
										Link an existing category if you already save into one.
									</FieldDescription>
								</Field>
							)}
						/>
					</CollapsibleContent>
				</Collapsible>
			)}
			<Controller
				name="notes"
				control={form.control}
				render={({ field }) => (
					<Field>
						<FieldLabel>Notes</FieldLabel>
						<Textarea {...field} value={field.value ?? ""} rows={2} />
					</Field>
				)}
			/>
			{formError && <p className="text-sm text-destructive">{formError}</p>}
		</FieldGroup>
	);
}
