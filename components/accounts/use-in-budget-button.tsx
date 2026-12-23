import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function UseInBudgetButton({
	accounts,
	onPick,
}: {
	accounts: Account[];
	onPick: (account: Account) => void;
}) {
	const only = accounts.length === 1 ? accounts[0] : null;
	const button = (
		<Button
			className="h-11 min-h-11"
			onClick={only ? () => onPick(only) : undefined}
		>
			Use in budget
		</Button>
	);

	if (only) return button;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
			<DropdownMenuContent align="center">
				{accounts.map((account) => (
					<DropdownMenuItem
						key={account.id}
						className="min-h-11 px-3"
						onSelect={() => onPick(account)}
					>
						{account.name}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
