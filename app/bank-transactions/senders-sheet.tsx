"use client";

import { Settings2, Unplug } from "lucide-react";
import type { BankSenderConfig } from "@/app/actions/bank/sender-config";
import ConfirmDialog from "@/components/confirm-dialog";
import PageSection from "@/components/page-section";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import SenderConfig from "./sender-config";
import { useDisconnectMail } from "./use-disconnect-mail";

export default function SendersSheet({
	email,
	configs,
	open,
	onOpenChange,
}: {
	email: string | null;
	configs: BankSenderConfig[];
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const { isDisconnecting, disconnect } = useDisconnectMail();

	return (
		<ResponsiveSheet
			open={open}
			onOpenChange={onOpenChange}
			title="Bank email settings"
			description="Choose which senders to import from, and manage the Gmail connection."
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
				<PageSection
					title="Senders"
					description="Only emails from these addresses are read. Each one imports into its own account."
				>
					<SenderConfig configs={configs} />
				</PageSection>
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
			</div>
		</ResponsiveSheet>
	);
}
