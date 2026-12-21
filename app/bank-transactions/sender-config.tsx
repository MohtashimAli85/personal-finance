import { AlertCircle, Plus, Trash2 } from "lucide-react";
import type { BankSenderConfig } from "@/app/actions/bank/sender-config";
import AccountCombobox from "@/components/accounts/account-combobox";
import ConfirmDialog from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/tailwindcss/utils";
import SenderSuggestions from "./sender-suggestions";
import { type BankSource, SOURCE_COPY } from "./source-copy";
import { NEW_ACCOUNT, useSenderConfig } from "./use-sender-config";

const NEW_ACCOUNT_LABEL = "New account…";

export default function SenderConfig({
	configs,
	source,
}: {
	configs: BankSenderConfig[];
	source: BankSource;
}) {
	const copy = SOURCE_COPY[source];
	const {
		isPending,
		senderEmail,
		setSenderEmail,
		accountId,
		setAccountId,
		isNewAccount,
		newAccountName,
		setNewAccountName,
		canAdd,
		error,
		pendingDelete,
		setPendingDelete,
		handleAdd,
		pickSuggestion,
		handleToggle,
		handleRemove,
	} = useSenderConfig();

	return (
		<div className="flex flex-col gap-3">
			{configs.length > 0 && (
				<ul className="divide-y rounded-lg border">
					{configs.map((config) => (
						<li key={config.id} className="flex items-center gap-3 px-3 py-2">
							<div
								className={cn(
									"min-w-0 flex-1",
									!config.enabled && "opacity-60",
								)}
							>
								<p className="truncate text-sm font-medium">
									{config.accountName}
								</p>
								<p className="truncate text-xs text-muted-foreground">
									{config.enabled ? config.senderEmail : "Paused"}
								</p>
							</div>
							<Switch
								checked={config.enabled}
								onCheckedChange={(checked) => handleToggle(config.id, checked)}
								disabled={isPending}
								aria-label={`Import from ${config.senderEmail}`}
							/>
							<Button
								variant="ghost"
								size="icon-sm"
								disabled={isPending}
								aria-label={`Remove ${config.senderEmail}`}
								onClick={() => setPendingDelete(config)}
							>
								<Trash2 className="text-destructive" />
							</Button>
						</li>
					))}
				</ul>
			)}

			<SenderSuggestions
				configs={configs}
				source={source}
				onPick={pickSuggestion}
				disabled={isPending}
			/>

			<form
				className="flex flex-col gap-2"
				onSubmit={(e) => {
					e.preventDefault();
					handleAdd();
				}}
			>
				<Input
					type={copy.senderType}
					placeholder={copy.senderPlaceholder}
					aria-label={copy.senderLabel}
					value={senderEmail}
					onChange={(e) => setSenderEmail(e.target.value)}
					disabled={isPending}
				/>
				<AccountCombobox
					value={accountId}
					label={isNewAccount ? NEW_ACCOUNT_LABEL : undefined}
					onChange={setAccountId}
					extraItems={[{ value: NEW_ACCOUNT, label: NEW_ACCOUNT_LABEL }]}
					placeholder="Pick an account"
				/>
				{isNewAccount && (
					<Input
						placeholder="New account name"
						aria-label="New account name"
						value={newAccountName}
						onChange={(e) => setNewAccountName(e.target.value)}
						disabled={isPending}
					/>
				)}
				<Button type="submit" variant="outline" disabled={isPending || !canAdd}>
					<Plus />
					Add sender
				</Button>
			</form>
			{error && (
				<p className="flex items-center gap-2 text-sm text-destructive">
					<AlertCircle className="size-4 shrink-0" />
					{error}
				</p>
			)}

			<ConfirmDialog
				open={pendingDelete !== null}
				onOpenChange={(open) => !open && setPendingDelete(null)}
				title={`Remove ${pendingDelete?.accountName ?? "sender"}?`}
				description={
					<>
						New emails from {pendingDelete?.senderEmail} will no longer be
						imported. Transactions already imported are kept. To pause imports
						without removing the sender, switch it off instead.
					</>
				}
				confirmLabel="Remove"
				onConfirm={handleRemove}
			/>
		</div>
	);
}
