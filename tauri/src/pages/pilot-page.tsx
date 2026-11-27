import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { usePilotAccounts } from "./use-pilot-accounts";
import { usePilotBenchmark } from "./use-pilot-benchmark";
import { usePilotQuickAdd } from "./use-pilot-quick-add";

export default function PilotPage() {
	const { accounts, loading, refresh } = usePilotAccounts();
	const quickAdd = usePilotQuickAdd(refresh);
	const benchmark = usePilotBenchmark();

	return (
		<div className="flex flex-col gap-4 p-4">
			<Card>
				<CardHeader>
					<CardTitle>Accounts</CardTitle>
				</CardHeader>
				<CardContent>
					{loading ? (
						<p className="text-sm text-muted-foreground">Loading…</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Name</TableHead>
									<TableHead className="text-right">Balance</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{accounts.map((account) => (
									<TableRow key={account.id}>
										<TableCell>{account.name}</TableCell>
										<TableCell className="text-right">
											{(account.balance / 100).toFixed(2)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Quick add</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-col gap-3">
					<div className="flex gap-2">
						<Input
							value={quickAdd.text}
							onChange={(event) => quickAdd.setText(event.target.value)}
							placeholder="3000 fast food"
							disabled={quickAdd.busy}
						/>
						<Button
							onClick={() => void quickAdd.submit()}
							disabled={quickAdd.busy}
						>
							Add
						</Button>
					</div>
					{quickAdd.error && (
						<p className="text-sm text-destructive">{quickAdd.error}</p>
					)}
					{quickAdd.result && (
						<div className="flex items-center gap-2 text-sm">
							<span>
								Added {quickAdd.result.category} ·{" "}
								{(quickAdd.result.amount / 100).toFixed(2)}
							</span>
							<Button
								variant="outline"
								size="sm"
								onClick={() => void quickAdd.undo()}
								disabled={quickAdd.busy}
							>
								Undo
							</Button>
						</div>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Benchmark</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-col gap-3">
					<Button
						onClick={() => void benchmark.run()}
						disabled={benchmark.running}
					>
						{benchmark.running ? "Running…" : "Run benchmark"}
					</Button>
					{benchmark.rows.length > 0 && (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Operation</TableHead>
									<TableHead className="text-right">Median (ms)</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{benchmark.rows.map((row) => (
									<TableRow key={row.name}>
										<TableCell>{row.name}</TableCell>
										<TableCell className="text-right">
											{row.medianMs.toFixed(2)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
