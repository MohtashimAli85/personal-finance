"use client";

import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import {
	Drawer,
	DrawerClose,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
} from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { SidebarMenuButton } from "../ui/sidebar";
import { AddAccountFields } from "./add-account-fields";
import { useAddAccount } from "./use-add-account";

const title = "Add account";
const description =
	"Enter today's balance from your bank. Off-budget accounts, like investments or loans, count toward net worth but not your budget.";

function DefaultTrigger() {
	return (
		<SidebarMenuButton>
			<Plus /> Add account
		</SidebarMenuButton>
	);
}

export default function AddAccount({
	trigger,
	open: controlledOpen,
	onOpenChange: controlledOnOpenChange,
}: {
	trigger?: ReactNode;
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
}) {
	const isMobile = useIsMobile();
	const { open, onOpenChange, form, onSubmit } = useAddAccount({
		open: controlledOpen,
		onOpenChange: controlledOnOpenChange,
	});

	const triggerNode = trigger === null ? null : (trigger ?? <DefaultTrigger />);

	if (isMobile) {
		return (
			<Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
				{triggerNode ? (
					<DrawerTrigger asChild>{triggerNode}</DrawerTrigger>
				) : null}
				<DrawerContent className="max-h-[90svh]">
					<DrawerHeader>
						<DrawerTitle>{title}</DrawerTitle>
						<DrawerDescription>{description}</DrawerDescription>
					</DrawerHeader>
					<form
						onSubmit={form.handleSubmit(onSubmit)}
						className="flex min-h-0 flex-1 flex-col"
					>
						<div className="min-h-0 overflow-y-auto px-4 pb-2">
							<AddAccountFields
								form={form}
								balanceClassName="h-14 text-xl font-semibold"
							/>
						</div>
						<DrawerFooter className="border-t pt-4">
							<Button type="submit" className="h-11 min-h-11 w-full">
								Save
							</Button>
							<DrawerClose asChild>
								<Button
									type="button"
									variant="outline"
									className="h-11 min-h-11 w-full"
								>
									Cancel
								</Button>
							</DrawerClose>
						</DrawerFooter>
					</form>
				</DrawerContent>
			</Drawer>
		);
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			{triggerNode ? (
				<DialogTrigger asChild>{triggerNode}</DialogTrigger>
			) : null}
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				<form onSubmit={form.handleSubmit(onSubmit)}>
					<AddAccountFields form={form} />
					<DialogFooter className="pt-4">
						<Button type="submit">Add account</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
