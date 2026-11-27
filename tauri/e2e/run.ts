import { type ChildProcess, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

type ScenarioResult = {
	name: string;
	passed: boolean;
	detail?: string;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");
const outputDir = path.resolve(here, "../e2e-output");

function getFreePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = net.createServer();
		server.on("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			if (!address || typeof address === "string") {
				server.close(() => reject(new Error("no port")));
				return;
			}
			const { port } = address;
			server.close((err) => (err ? reject(err) : resolve(port)));
		});
	});
}

async function waitForHttp(url: string, timeoutMs = 60000) {
	const start = Date.now();
	while (Date.now() - start < timeoutMs) {
		try {
			const res = await fetch(url);
			if (res.ok || res.status < 500) return;
		} catch {}
		await delay(250);
	}
	throw new Error(`Timed out waiting for ${url}`);
}

async function waitForBridge(child: ChildProcess, timeoutMs = 60000) {
	const start = Date.now();
	let output = "";
	return await new Promise<{ url: string; db: string }>((resolve, reject) => {
		const timer = setInterval(() => {
			if (Date.now() - start > timeoutMs) {
				clearInterval(timer);
				reject(new Error(`Bridge did not start.\n${output}`));
			}
		}, 500);
		child.stdout?.on("data", (chunk) => {
			output += String(chunk);
			const urlMatch = output.match(/DEV_BRIDGE_URL=(http:\/\/[^\s]+)/);
			const dbMatch = output.match(/DEV_BRIDGE_DB=([^\s]+)/);
			if (urlMatch && dbMatch) {
				clearInterval(timer);
				resolve({ url: urlMatch[1], db: dbMatch[1] });
			}
		});
		child.stderr?.on("data", (chunk) => {
			output += String(chunk);
		});
		child.on("exit", (code) => {
			clearInterval(timer);
			reject(new Error(`Bridge exited early (${code}).\n${output}`));
		});
	});
}

function stopChild(child: ChildProcess | undefined) {
	if (!child || !child.pid) return;
	try {
		child.kill("SIGTERM");
	} catch {}
}

async function stopChildAndWait(child: ChildProcess | undefined) {
	if (!child || !child.pid) return;
	const pid = child.pid;
	stopChild(child);
	const start = Date.now();
	while (Date.now() - start < 5000) {
		try {
			process.kill(pid, 0);
			await delay(100);
		} catch {
			return;
		}
	}
	try {
		process.kill(pid, "SIGKILL");
	} catch {}
}

function findChromium(): string {
	const candidates = [
		process.env.CHROME_BIN,
		"/Applications/Dia.app/Contents/MacOS/Dia",
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		"/Applications/Chromium.app/Contents/MacOS/Chromium",
		"/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
		"/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
	].filter((value): value is string => Boolean(value));
	for (const candidate of candidates) {
		if (fs.existsSync(candidate)) return candidate;
	}
	throw new Error(
		"No Chromium-based browser executable found. Set CHROME_BIN or install Chrome.",
	);
}

async function main() {
	const results: ScenarioResult[] = [];
	const tempDirs: string[] = [];
	let bridge: ChildProcess | undefined;
	let vite: ChildProcess | undefined;
	let context:
		| Awaited<ReturnType<typeof chromium.launchPersistentContext>>
		| undefined;

	const record = (name: string, passed: boolean, detail?: string) => {
		results.push({ name, passed, detail });
		const status = passed ? "PASS" : "FAIL";
		console.log(`${status}  ${name}${detail ? ` — ${detail}` : ""}`);
	};

	try {
		fs.mkdirSync(outputDir, { recursive: true });
		const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-e2e-db-"));
		tempDirs.push(dbDir);
		const dbPath = path.join(dbDir, "finance.sqlite");

		const bridgePort = await getFreePort();
		bridge = spawn(
			path.resolve(repoRoot, "node_modules/.bin/tsx"),
			[
				"--tsconfig",
				"tauri/dev-bridge/tsconfig.json",
				"tauri/dev-bridge/server.ts",
				"--db",
				dbPath,
				"--seed",
				"--port",
				String(bridgePort),
			],
			{
				cwd: repoRoot,
				stdio: ["ignore", "pipe", "pipe"],
				env: { ...process.env },
			},
		);
		const bridgeInfo = await waitForBridge(bridge);
		record("bridge starts", true, bridgeInfo.url);

		const vitePort = await getFreePort();
		vite = spawn(
			path.resolve(repoRoot, "node_modules/.bin/vite"),
			[
				"--config",
				"tauri/vite.config.ts",
				"--host",
				"127.0.0.1",
				"--port",
				String(vitePort),
				"--strictPort",
			],
			{
				cwd: repoRoot,
				stdio: ["ignore", "pipe", "pipe"],
				env: { ...process.env, VITE_DEV_BRIDGE_URL: bridgeInfo.url },
			},
		);
		vite.stdout?.on("data", () => {});
		vite.stderr?.on("data", () => {});
		const viteUrl = `http://127.0.0.1:${vitePort}`;
		await waitForHttp(viteUrl, 90000);
		record("vite starts", true, viteUrl);

		const chromiumPath = findChromium();
		const userDataDir = fs.mkdtempSync(
			path.join(os.tmpdir(), "pf-e2e-chrome-"),
		);
		tempDirs.push(userDataDir);
		context = await chromium.launchPersistentContext(userDataDir, {
			executablePath: chromiumPath,
			headless: true,
			viewport: { width: 1280, height: 800 },
			args: ["--headless=new"],
		});
		const page = context.pages()[0] ?? (await context.newPage());

		const screenshot = async (name: string) => {
			const file = path.join(outputDir, name);
			await page.screenshot({ path: file, fullPage: true });
			return file;
		};

		// Scenario: /dev/db self-test page all green
		try {
			await page.goto(`${viteUrl}/dev/db`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.getByRole("button", { name: "Run self-test" }).click();
			await page.waitForFunction(
				() => {
					const badges = Array.from(
						document.querySelectorAll("span,div"),
					).filter((el) =>
						["Pass", "Fail", "Running", "Idle"].includes(
							(el.textContent ?? "").trim(),
						),
					);
					const texts = badges.map((el) => (el.textContent ?? "").trim());
					return (
						texts.includes("Pass") &&
						!texts.includes("Running") &&
						!texts.includes("Idle")
					);
				},
				{ timeout: 120000 },
			);
			const statuses = await page.$$eval(".rounded-lg.border.p-3", (rows) =>
				rows.map((row) => {
					const label =
						row.querySelector(".text-sm.font-medium")?.textContent?.trim() ??
						"";
					const status =
						row.querySelector("[data-slot='badge']")?.textContent?.trim() ??
						row.textContent?.trim() ??
						"";
					return { label, status };
				}),
			);
			const allPass =
				statuses.length > 0 && statuses.every((s) => s.status.includes("Pass"));
			await screenshot("dev-db-self-test.png");
			record(
				"/dev/db self-test all green",
				allPass,
				allPass ? `${statuses.length} checks passed` : JSON.stringify(statuses),
			);
		} catch (error) {
			await screenshot("dev-db-self-test-fail.png");
			record("/dev/db self-test all green", false, String(error));
		}

		// Scenario: /dev/pilot lists the seeded accounts with balances
		try {
			await page.setViewportSize({ width: 1280, height: 800 });
			await page.goto(`${viteUrl}/dev/pilot`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Checking") ?? false,
				{ timeout: 60000 },
			);
			const accountRows = await page.$$eval("table tbody tr", (rows) =>
				rows.map((row) => {
					const cells = row.querySelectorAll("td");
					return {
						name: cells[0]?.textContent?.trim() ?? "",
						balance: cells[1]?.textContent?.trim() ?? "",
					};
				}),
			);
			const names = accountRows.map((r) => r.name);
			const hasAll = ["Checking", "Savings", "Credit Card"].every((n) =>
				names.includes(n),
			);
			const hasBalances = accountRows.every(
				(r) => r.balance !== "" && r.balance !== "0.00",
			);
			await screenshot("pilot-accounts.png");
			record(
				"/dev/pilot lists seeded accounts with balances",
				hasAll && hasBalances,
				JSON.stringify(accountRows),
			);

			// Scenario: quick add "25 groceries" adds a transaction and its balance changes, Undo restores it
			try {
				const getBalances = async () =>
					await page.$$eval("table tbody tr", (rows) =>
						rows.map((row) => {
							const cells = row.querySelectorAll("td");
							return {
								name: cells[0]?.textContent?.trim() ?? "",
								balance: cells[1]?.textContent?.trim() ?? "",
							};
						}),
					);
				const before = await getBalances();
				const input = page.getByPlaceholder("3000 fast food");
				await input.fill("25 groceries");
				await page.getByRole("button", { name: "Add", exact: true }).click();
				await page.waitForFunction(
					() => document.body.textContent?.includes("Added") ?? false,
					{ timeout: 60000 },
				);
				await delay(500);
				const afterAdd = await getBalances();
				const changed = JSON.stringify(before) !== JSON.stringify(afterAdd);
				await screenshot("pilot-quick-add-added.png");

				await page.getByRole("button", { name: "Undo" }).click();
				await page.waitForFunction(
					() =>
						!document.body.textContent?.includes("Undo") ||
						document.body.textContent?.includes("Added") === false,
					{ timeout: 60000 },
				);
				await delay(500);
				const afterUndo = await getBalances();
				const restored = JSON.stringify(before) === JSON.stringify(afterUndo);
				await screenshot("pilot-quick-add-undone.png");
				record(
					'quick add "25 groceries" adds tx and balance changes, Undo restores',
					changed && restored,
					`changed=${changed} restored=${restored}`,
				);
			} catch (error) {
				await screenshot("pilot-quick-add-fail.png");
				record(
					'quick add "25 groceries" adds tx and balance changes, Undo restores',
					false,
					String(error),
				);
			}

			// Scenario: benchmark button runs and the medians table appears
			try {
				await page.getByRole("button", { name: "Run benchmark" }).click();
				await page.waitForFunction(
					() => {
						const headers = Array.from(document.querySelectorAll("th")).map(
							(el) => el.textContent?.trim() ?? "",
						);
						return headers.includes("Median (ms)");
					},
					{ timeout: 180000 },
				);
				const benchRows = await page.$$eval("table", (tables) => {
					const table = tables.find((t) =>
						t.textContent?.includes("Median (ms)"),
					);
					if (!table) return [];
					return Array.from(table.querySelectorAll("tbody tr")).map((row) => {
						const cells = row.querySelectorAll("td");
						return {
							name: cells[0]?.textContent?.trim() ?? "",
							medianMs: cells[1]?.textContent?.trim() ?? "",
						};
					});
				});
				await screenshot("pilot-benchmark.png");
				record(
					"benchmark button runs and medians table appears",
					benchRows.length > 0,
					JSON.stringify(benchRows),
				);
				console.log(`BENCHMARK_RESULTS=${JSON.stringify(benchRows)}`);
			} catch (error) {
				await screenshot("pilot-benchmark-fail.png");
				record(
					"benchmark button runs and medians table appears",
					false,
					String(error),
				);
			}
		} catch (error) {
			await screenshot("pilot-page-fail.png");
			record(
				"/dev/pilot lists seeded accounts with balances",
				false,
				String(error),
			);
		}

		// Scenario: app shell renders in light and dark theme and at phone width (390x844)
		try {
			await page.setViewportSize({ width: 1280, height: 800 });
			await page.goto(`${viteUrl}/`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.evaluate(() => localStorage.setItem("theme", "light"));
			await page.goto(`${viteUrl}/`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await delay(500);
			await screenshot("shell-light.png");

			await page.evaluate(() => localStorage.setItem("theme", "dark"));
			await page.goto(`${viteUrl}/`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await delay(500);
			await screenshot("shell-dark.png");

			await page.setViewportSize({ width: 390, height: 844 });
			await page.goto(`${viteUrl}/`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await delay(500);
			await screenshot("shell-phone-390x844.png");

			await page.setViewportSize({ width: 1280, height: 800 });
			record(
				"app shell renders in light and dark theme and at phone width (390x844)",
				true,
				"shell-light.png, shell-dark.png, shell-phone-390x844.png",
			);
		} catch (error) {
			await screenshot("shell-fail.png");
			record(
				"app shell renders in light and dark theme and at phone width (390x844)",
				false,
				String(error),
			);
		}
	} catch (error) {
		console.error(error);
		results.push({ name: "runner", passed: false, detail: String(error) });
	} finally {
		if (context) {
			await context.close().catch(() => {});
		}
		await stopChildAndWait(vite);
		await stopChildAndWait(bridge);
		for (const dir of tempDirs) {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	}

	console.log("\n=== E2E Results ===");
	const pad = Math.max(...results.map((r) => r.name.length), 10);
	for (const r of results) {
		console.log(
			`${r.passed ? "PASS" : "FAIL"}  ${r.name.padEnd(pad)}  ${r.detail ?? ""}`,
		);
	}
	const failed = results.filter((r) => !r.passed);
	console.log(`\n${results.length - failed.length}/${results.length} passed`);
	console.log(`Screenshots: ${outputDir}`);
	if (failed.length > 0) process.exit(1);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
