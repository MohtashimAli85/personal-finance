import HouseSpendDialog from "@/components/dashboard/house-spend-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
	Item,
	ItemActions,
	ItemContent,
	ItemDescription,
	ItemTitle,
} from "@/components/ui/item";

export default function HouseSpendSetting({
	excluded,
}: {
	excluded: string[];
}) {
	return (
		<Card>
			<CardContent>
				<Item className="p-0">
					<ItemContent>
						<ItemTitle>House running costs</ItemTitle>
						<ItemDescription>
							Used by the house spend figure on the dashboard.
						</ItemDescription>
					</ItemContent>
					<ItemActions>
						<HouseSpendDialog
							excluded={excluded}
							trigger={<Button variant="outline">Choose categories</Button>}
						/>
					</ItemActions>
				</Item>
			</CardContent>
		</Card>
	);
}
