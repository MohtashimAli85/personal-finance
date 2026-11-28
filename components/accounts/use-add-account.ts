"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { createAccount } from "@/app/actions/accounts/mutations";
import { useMutation } from "@/hooks/use-mutation";
import { type AccountValues, accountSchema, type SchemaInput } from "./schema";

const initialState = { message: "", success: false };

export function useAddAccount(options?: {
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}) {
	const [internalOpen, setInternalOpen] = useState(false);
	const open = options?.open ?? internalOpen;
	const setOpen = options?.onOpenChange ?? setInternalOpen;
	const [state, mutate] = useMutation<AccountValues>(
		createAccount,
		initialState,
	);
	const form = useForm<SchemaInput, unknown, AccountValues>({
		resolver: zodResolver(accountSchema),
		defaultValues: { name: "", initialBalance: "0", offBudget: false },
		errors: state?.errors,
	});

	const onOpenChange = (value: boolean) => {
		setOpen(value);
		if (!value) {
			setTimeout(() => {
				form.reset();
			}, 300);
		}
	};

	const onSubmit = (values: AccountValues) => {
		mutate(values, {
			onSuccess: () => {
				setOpen(false);
				toast.success(`Added ${values.name}`);
			},
		});
	};

	return { open, onOpenChange, form, onSubmit };
}
