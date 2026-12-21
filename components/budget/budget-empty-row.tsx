import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { TableCell, TableRow } from "@/components/ui/table";
import { useStarterBudget } from "./use-starter-budget";

export default function BudgetEmptyRow() {
	const { isPending, addSuggested } = useStarterBudget();
	return (
		<TableRow className="hover:bg-transparent">
			<TableCell colSpan={4} className="whitespace-normal">
				<Empty>
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<Wallet />
						</EmptyMedia>
						<EmptyTitle>Start your budget</EmptyTitle>
						<EmptyDescription>
							Use suggested groups and categories such as Bills, Groceries and
							Emergency fund, or add your own, then give each one an amount for
							the month.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<Button disabled={isPending} onClick={addSuggested}>
							Use suggested categories
						</Button>
					</EmptyContent>
				</Empty>
			</TableCell>
		</TableRow>
	);
}
