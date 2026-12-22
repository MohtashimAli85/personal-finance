import { Trash2 } from "lucide-react";
import { useNavigate } from "react-router";
import IconTile from "@/components/icon-tile";
import { SettingsRow } from "@/components/settings/settings-row";
import { useEraseAllData } from "../../hooks/use-erase-all-data";
import EraseAllDialog from "./erase-all-dialog";

export default function EraseAllRow() {
	const navigate = useNavigate();
	const erase = useEraseAllData({ onErased: () => navigate("/") });
	return (
		<>
			<SettingsRow
				icon={
					<IconTile
						tone="neutral"
						icon={Trash2}
						className="bg-destructive/15 text-destructive"
					/>
				}
				label="Erase all data"
				destructive
				onClick={erase.openDialog}
			/>
			<EraseAllDialog erase={erase} place="phone" />
		</>
	);
}
