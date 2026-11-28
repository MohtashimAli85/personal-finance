import { ArrowUp } from "lucide-react";
import QuickAddResult from "@/components/budget/quick-add-result";
import { useQuickAdd } from "@/components/budget/use-quick-add";
import FeedbackText from "@/components/feedback-text";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "@/components/ui/drawer";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { useBackClose } from "../hooks/use-back-close";

export function MobileQuickAddDock({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const quickAdd = useQuickAdd({ open, onOpenChange });
	useBackClose(open, () => onOpenChange(false));

	return (
		<Drawer open={open} onOpenChange={onOpenChange}>
			<DrawerContent className="md:hidden">
				<DrawerHeader className="pb-2">
					<DrawerTitle>Quick add</DrawerTitle>
					<DrawerDescription>
						An amount and a category. Add a date or account if you like.
					</DrawerDescription>
				</DrawerHeader>
				<form
					onSubmit={quickAdd.submit}
					className="flex flex-col gap-2 px-4 pb-4"
				>
					{quickAdd.added && !quickAdd.error && (
						<QuickAddResult
							added={quickAdd.added}
							onUndo={quickAdd.undoAdded}
							isUndoing={quickAdd.isUndoing}
						/>
					)}
					<InputGroup>
						<InputGroupInput
							autoFocus
							value={quickAdd.text}
							onChange={(event) => quickAdd.setText(event.target.value)}
							placeholder="3000 fast food yesterday"
							aria-label="Describe the transaction"
							maxLength={200}
							enterKeyHint="send"
						/>
						<InputGroupAddon align="inline-end">
							<InputGroupButton
								type="submit"
								size="icon-xs"
								variant="default"
								disabled={quickAdd.isPending || !quickAdd.text.trim()}
								aria-label="Add transaction"
							>
								{quickAdd.isPending ? <Spinner /> : <ArrowUp />}
							</InputGroupButton>
						</InputGroupAddon>
					</InputGroup>
					<FeedbackText feedback={quickAdd.error} />
				</form>
			</DrawerContent>
		</Drawer>
	);
}
