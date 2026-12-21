"use client";

import { Settings2, Unplug } from "lucide-react";
import type { BankSenderConfig } from "@/app/actions/bank/sender-config";
import ConfirmDialog from "@/components/confirm-dialog";
import PageSection from "@/components/page-section";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useBackClose } from "@/tauri/src/hooks/use-back-close";
import SenderConfig from "./sender-config";
import { type BankSource, SOURCE_COPY } from "./source-copy";
import { useDisconnectMail } from "./use-disconnect-mail";

export default function SendersSheet({
	source,
	email,
	configs,
	open,
	onOpenChange,
}: {
	source: BankSource;
	email: string | null;
	configs: BankSenderConfig[];
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { isDisconnecting, disconnect } = useDisconnectMail();
	const copy = SOURCE_COPY[source];
	useBackClose(open, () => onOpenChange(false));

	return (
		<ResponsiveSheet
			open={open}
			onOpenChange={onOpenChange}
			title={copy.sheetTitle}
			description={copy.sheetDescription}
			desktopSide="right"
			contentClassName="sm:max-w-md"
			bodyClassName="px-4 pb-6"
			trigger={
				<Button variant="outline" data-tour="bank-senders">
					<Settings2 />
					<span className="max-sm:sr-only">Senders</span>
				</Button>
			}
		>
			<div className="flex flex-col gap-8">
				<PageSection title="Senders" description={copy.senderSection}>
					<SenderConfig configs={configs} source={source} />
				</PageSection>
				{source === "gmail" && (
					<PageSection
						title="Gmail"
						description={`Connected as ${email}. Disconnecting stops syncing and removes the saved app password. Imported transactions stay.`}
					>
						<ConfirmDialog
							title="Disconnect Gmail?"
							description="Syncing stops and the saved app password is removed. Transactions already imported stay."
							confirmLabel="Disconnect"
							onConfirm={disconnect}
							trigger={
								<Button
									variant="destructive"
									className="self-start"
									disabled={isDisconnecting}
								>
									<Unplug />
									Disconnect Gmail
								</Button>
							}
						/>
					</PageSection>
				)}
			</div>
		</ResponsiveSheet>
	);
}
