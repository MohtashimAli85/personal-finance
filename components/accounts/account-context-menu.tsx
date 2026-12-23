import {
	ContextMenu,
	ContextMenuContent,
	ContextMenuItem,
	ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { DialogTrigger } from "../ui/dialog";

interface AccountContextMenuProps {
	children: React.ReactNode;
	onRename: () => void;
	switchLabel: string;
	onSwitch: () => void;
}
const AccountContextMenu = ({
	children,
	onRename,
	switchLabel,
	onSwitch,
}: AccountContextMenuProps) => {
	return (
		<ContextMenu>
			<ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
			<ContextMenuContent>
				<ContextMenuItem onClick={onRename}>Rename</ContextMenuItem>
				<ContextMenuItem onClick={onSwitch}>{switchLabel}</ContextMenuItem>
				<ContextMenuItem asChild className="w-full">
					<DialogTrigger>Close</DialogTrigger>
				</ContextMenuItem>
			</ContextMenuContent>
		</ContextMenu>
	);
};

export default AccountContextMenu;
