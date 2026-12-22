import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EraseAllDataState } from "../../hooks/use-erase-all-data";

export default function EraseAllDialog({
	erase,
	place,
}: {
	erase: EraseAllDataState;
	place: "phone" | "device";
}) {
	return (
		<Dialog open={erase.open} onOpenChange={(next) => !next && erase.close()}>
			<DialogContent>
				<form
					className="contents"
					onSubmit={(event) => {
						event.preventDefault();
						void erase.erase();
					}}
				>
					<DialogHeader>
						<DialogTitle>Erase all data?</DialogTitle>
						<DialogDescription>
							This deletes every account, transaction, budget and setting on
							this {place}, including saved AI keys. It can&apos;t be undone.
						</DialogDescription>
					</DialogHeader>
					<div className="flex flex-col gap-2">
						<Label htmlFor="erase-confirmation">Type ERASE to confirm</Label>
						<Input
							id="erase-confirmation"
							value={erase.typed}
							disabled={erase.running}
							autoCapitalize="characters"
							autoComplete="off"
							autoCorrect="off"
							spellCheck={false}
							onChange={(event) => erase.setTyped(event.target.value)}
						/>
					</div>
					{erase.error && (
						<p className="text-sm text-destructive wrap-anywhere">
							{erase.error}
						</p>
					)}
					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							className="h-11 md:h-8"
							disabled={erase.running}
							onClick={erase.close}
						>
							Cancel
						</Button>
						<Button
							type="submit"
							className="h-11 bg-destructive text-white hover:bg-destructive/90 md:h-8 dark:bg-destructive dark:hover:bg-destructive/90"
							disabled={!erase.canConfirm}
						>
							Erase everything
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
