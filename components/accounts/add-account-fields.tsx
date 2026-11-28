"use client";

import { Controller, type UseFormReturn } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Field,
	FieldError,
	FieldGroup,
	FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputNumber } from "@/components/ui/input-number";
import { cn } from "@/lib/tailwindcss/utils";
import type { AccountValues, SchemaInput } from "./schema";

export function AddAccountFields({
	form,
	balanceClassName,
}: {
	form: UseFormReturn<SchemaInput, unknown, AccountValues>;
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
						<Input {...field} autoFocus aria-invalid={fieldState.invalid} />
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
							inputMode="decimal"
							className={cn("text-right tabular-nums", balanceClassName)}
							aria-invalid={fieldState.invalid}
						/>
						<FieldError>{fieldState.error?.message}</FieldError>
					</Field>
				)}
			/>
			<Controller
				name="offBudget"
				control={form.control}
				render={({ field }) => (
					<Field orientation="horizontal">
						<FieldLabel
							htmlFor="off-budget"
							className="min-h-11 w-full cursor-pointer items-center gap-3 md:min-h-0"
						>
							<Checkbox
								id="off-budget"
								checked={field.value}
								onCheckedChange={field.onChange}
							/>
							Off budget
						</FieldLabel>
					</Field>
				)}
			/>
		</FieldGroup>
	);
}
