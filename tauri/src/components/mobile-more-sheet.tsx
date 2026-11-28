import { CommandMenuSearch } from "@/components/command-menu/command-menu";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import { useBackClose } from "../hooks/use-back-close";

export function MobileMoreSheet({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	useBackClose(open, () => onOpenChange(false));

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent className="md:hidden max-h-[85vh]">
				<DrawerHeader className="pb-2">
					<DrawerTitle>More</DrawerTitle>
					<DrawerDescription className="sr-only">
						Search and navigate
					</DrawerDescription>
				</DrawerHeader>
				<div className="min-h-0 flex-1 overflow-hidden px-4 pb-4">
					<CommandMenuSearch onSelect={() => onOpenChange(false)} />
				</div>
			</DrawerContent>
		</Drawer>
	);
}
