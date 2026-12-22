"use client";

import { Plus, WalletCards } from "lucide-react";
import { TONE_CLASS } from "@/components/note-tone-classes";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import AddAccount from "./add-account";

const DEFAULT_DESCRIPTION =
	"Every transaction belongs to an account. Add one to get started.";

export default function NoAccountEmpty({
	description = DEFAULT_DESCRIPTION,
	onAddAccount,
	className,
}: {
	description?: string;
	onAddAccount?: () => void;
	className?: string;
}) {
	const button = (
		<Button className="h-11 min-h-11" onClick={onAddAccount}>
			<Plus /> Add account
		</Button>
	);

	return (
		<Empty className={className}>
			<EmptyHeader>
				<EmptyMedia variant="icon" className={TONE_CLASS.blue.tile}>
					<WalletCards />
				</EmptyMedia>
				<EmptyTitle>Add an account first</EmptyTitle>
				<EmptyDescription>{description}</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				{onAddAccount ? button : <AddAccount trigger={button} />}
			</EmptyContent>
		</Empty>
	);
}
