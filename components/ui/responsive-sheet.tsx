"use client";

import type { FormEvent, ReactNode } from "react";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
	DrawerTrigger,
} from "@/components/ui/drawer";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/tailwindcss/utils";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";

export function ResponsiveSheet({
	open,
	onOpenChange,
	title,
	description,
	children,
	footer,
	trigger,
	desktopSide = "right",
	contentClassName,
	headerClassName,
	bodyClassName,
	hideHeader = false,
	onSubmit,
}: {
	open?: boolean;
	onOpenChange?: (open: boolean) => void;
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
	footer?: ReactNode;
	trigger?: ReactNode;
	desktopSide?: "top" | "right" | "bottom" | "left";
	contentClassName?: string;
	headerClassName?: string;
	bodyClassName?: string;
	hideHeader?: boolean;
	onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
}) {
	const isMobile = useIsMobile();
	useBackClose(Boolean(open), () => onOpenChange?.(false));
	const body = (
		<div
			className={cn(
				"min-h-0 flex-1 overflow-y-auto px-4 pb-4",
				bodyClassName,
			)}
		>
			{children}
		</div>
	);
	const footerNode = footer ? (
		<DrawerFooter className="border-t pt-4">{footer}</DrawerFooter>
	) : null;
	const sheetFooterNode = footer ? <SheetFooter>{footer}</SheetFooter> : null;

	if (isMobile) {
		const content = (
			<>
				<DrawerHeader
					className={cn(hideHeader && "sr-only", headerClassName)}
				>
					<DrawerTitle>{title}</DrawerTitle>
					{description ? (
						<DrawerDescription>{description}</DrawerDescription>
					) : null}
				</DrawerHeader>
				{onSubmit ? (
					<form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
						{body}
						{footerNode}
					</form>
				) : (
					<>
						{body}
						{footerNode}
					</>
				)}
			</>
		);
		return (
			<Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
				{trigger ? <DrawerTrigger asChild>{trigger}</DrawerTrigger> : null}
				<DrawerContent className={contentClassName}>
					{content}
				</DrawerContent>
			</Drawer>
		);
	}

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			{trigger ? <SheetTrigger asChild>{trigger}</SheetTrigger> : null}
			<SheetContent
				side={desktopSide}
				className={cn("overflow-y-auto", contentClassName)}
			>
				<SheetHeader className={headerClassName}>
					<SheetTitle>{title}</SheetTitle>
					{description ? (
						<SheetDescription>{description}</SheetDescription>
					) : null}
				</SheetHeader>
				{onSubmit ? (
					<form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
						<div
							className={cn(
								"min-h-0 flex-1 overflow-y-auto",
								bodyClassName,
							)}
						>
							{children}
						</div>
						{sheetFooterNode}
					</form>
				) : (
					<>
						<div
							className={cn(
								"min-h-0 flex-1 overflow-y-auto",
								bodyClassName,
							)}
						>
							{children}
						</div>
						{sheetFooterNode}
					</>
				)}
			</SheetContent>
		</Sheet>
	);
}
