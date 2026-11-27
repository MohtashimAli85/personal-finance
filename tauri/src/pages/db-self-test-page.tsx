import PageContainer from "@/components/page-container";
import PageHeader from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useDbSelfTest } from "./use-db-self-test";

export default function DbSelfTestPage() {
	const { checks, running, run } = useDbSelfTest();
	return (
		<PageContainer>
			<PageHeader
				title="Database self-test"
				description="Phase 1b database checks"
			>
				<Button disabled={running} onClick={run}>
					{running ? "Running…" : "Run self-test"}
				</Button>
			</PageHeader>
			<Card>
				<CardHeader>
					<CardTitle>Checks</CardTitle>
				</CardHeader>
				<CardContent className="flex flex-col gap-3">
					{checks.map((check) => (
						<div
							key={check.id}
							className="flex items-start justify-between gap-3 rounded-lg border p-3"
						>
							<div className="flex flex-col gap-1">
								<span className="text-sm font-medium">{check.label}</span>
								{check.detail && (
									<span className="text-xs text-muted-foreground">
										{check.detail}
									</span>
								)}
							</div>
							<Badge
								variant={
									check.status === "fail"
										? "destructive"
										: check.status === "pass"
											? "default"
											: "secondary"
								}
							>
								{check.status === "pass"
									? "Pass"
									: check.status === "fail"
										? "Fail"
										: check.status === "running"
											? "Running"
											: "Idle"}
							</Badge>
						</div>
					))}
				</CardContent>
			</Card>
		</PageContainer>
	);
}
