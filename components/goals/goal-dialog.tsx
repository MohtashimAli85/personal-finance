"use client";

import type * as React from "react";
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
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import type { GoalView } from "@/lib/goal";
import { GoalFormFields, type LinkableCategory } from "./goal-form-fields";
import { useGoalForm } from "./use-goal-form";

export type { LinkableCategory };

export default function GoalDialog({
	goal,
	linkableCategories = [],
	trigger,
}: {
	goal?: GoalView;
	linkableCategories?: LinkableCategory[];
	trigger: React.ReactNode;
}) {
	const isMobile = useIsMobile();
	const {
		form,
		open,
		handleOpenChange,
		showMore,
		setShowMore,
		formError,
		isPending,
		isEdit,
		monthlyHint,
		onSubmit,
	} = useGoalForm(goal);

	const title = isEdit ? "Edit goal" : "New savings goal";
	const description = isEdit
		? "Update the target or deadline."
		: "Save a bit each month toward something.";
	const saveLabel = isEdit ? "Save changes" : "Create goal";
	const fields = (
		<GoalFormFields
			form={form}
			isEdit={isEdit}
			linkableCategories={linkableCategories}
			showMore={showMore}
			onShowMoreChange={setShowMore}
			formError={formError}
			monthlyHint={monthlyHint}
		/>
	);

	if (isMobile) {
		return (
			<ResponsiveSheet
				open={open}
				onOpenChange={handleOpenChange}
				title={title}
				description={description}
				trigger={trigger}
				onSubmit={onSubmit}
				footer={
					<Button
						type="submit"
						disabled={isPending}
						className="h-12 min-h-12 w-full"
					>
						{saveLabel}
					</Button>
				}
			>
				{fields}
			</ResponsiveSheet>
		);
	}

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogTrigger asChild>{trigger}</DialogTrigger>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{description}</DialogDescription>
				</DialogHeader>
				<form onSubmit={onSubmit}>
					{fields}
					<DialogFooter>
						<Button type="submit" disabled={isPending}>
							{saveLabel}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
