import { Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardAction,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { useEraseAllData } from "../../hooks/use-erase-all-data";
import EraseAllDialog from "./erase-all-dialog";

export default function EraseAllData() {
	const erase = useEraseAllData();
	return (
		<>
			<Card className="border-destructive/40">
				<CardHeader>
					<CardTitle className="flex items-center gap-2 text-base text-destructive">
						<TriangleAlert className="size-4" />
						Erase all data
					</CardTitle>
					<CardDescription>
						Delete every account, transaction and setting on this device. This
						can&apos;t be undone.
					</CardDescription>
					<CardAction>
						<Button
							variant="destructive"
							disabled={erase.running}
							onClick={erase.openDialog}
						>
							<Trash2 className="size-4" />
							Erase all data
						</Button>
					</CardAction>
				</CardHeader>
			</Card>
			<EraseAllDialog erase={erase} place="device" />
		</>
	);
}
