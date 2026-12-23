"use client";

import { Controller, type UseFormReturn } from "react-hook-form";
import {
	Field,
	FieldContent,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
	FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputNumber } from "@/components/ui/input-number";
import { Switch } from "@/components/ui/switch";
import type { RegionExamples } from "@/lib/region";
import { cn } from "@/lib/tailwindcss/utils";
import type { AccountValues, SchemaInput } from "./schema";

export function AddAccountFields({
	form,
	examples,
	showTrackOnly,
	balanceClassName,
}: {
	form: UseFormReturn<SchemaInput, unknown, AccountValues>;
	examples: RegionExamples;
	showTrackOnly: boolean;
	balanceClassName?: string;
}) {
	return (
		<FieldGroup className="group">
			<Controller
				name="name"
				control={form.control}
				render={({ field, fieldState }) => (
					<Field data-invalid={fieldState.invalid}>
						<FieldLabel>Name</FieldLabel>
						<Input
							{...field}
							autoFocus
							placeholder={`e.g. ${examples.bank}, Cash, ${examples.wallet}`}
							aria-invalid={fieldState.invalid}
						/>
						<FieldError>{fieldState.error?.message}</FieldError>
					</Field>
				)}
			/>
			<Controller
				name="initialBalance"
				control={form.control}
				render={({ field, fieldState }) => (
					<Field data-invalid={fieldState.invalid}>
						<FieldLabel>Current balance</FieldLabel>
						<InputNumber
							{...field}
							placeholder="0"
							inputMode="decimal"
							className={cn("text-right tabular-nums", balanceClassName)}
							aria-invalid={fieldState.invalid}
						/>
						<FieldError>{fieldState.error?.message}</FieldError>
					</Field>
				)}
			/>
			{showTrackOnly && (
				<Controller
					name="offBudget"
					control={form.control}
					render={({ field }) => (
						<FieldLabel htmlFor="off-budget">
							<Field orientation="horizontal" className="min-h-11">
								<FieldContent>
									<FieldTitle>Track only, don't budget</FieldTitle>
									<FieldDescription>
										For savings, investments or loans. Counts in net worth, not
										your budget.
									</FieldDescription>
								</FieldContent>
								<Switch
									id="off-budget"
									checked={field.value}
									onCheckedChange={field.onChange}
								/>
							</Field>
						</FieldLabel>
					)}
				/>
			)}
		</FieldGroup>
	);
}
