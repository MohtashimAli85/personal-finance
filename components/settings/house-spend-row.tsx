import { House } from "lucide-react";
import HouseSpendDialog from "@/components/dashboard/house-spend-dialog";
import IconTile from "@/components/icon-tile";
import { SettingsRow } from "./settings-row";

export default function HouseSpendRow({ excluded }: { excluded: string[] }) {
	return (
		<HouseSpendDialog
			excluded={excluded}
			trigger={
				<SettingsRow
					icon={<IconTile tone="neutral" icon={House} />}
					label="House spend"
				/>
			}
		/>
	);
}
