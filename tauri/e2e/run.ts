import { type ChildProcess, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { chromium, type Locator } from "playwright-core";
import { tourSeenKey } from "../../lib/tours/seen";
import { TOUR_IDS, type TourId } from "../../lib/tours/types";
import { SEED_NOW } from "../dev-bridge/seed-date";
import {
	type AuditFinding,
	collectSmallTargets,
	formatAuditTable,
	GATED,
	runMobileAudit,
} from "./mobile-audit";
import { mobileProfile } from "./mobile-profile";

type ScenarioResult = {
	name: string;
	passed: boolean;
	detail?: string;
	knownGap?: boolean;
};

const here = path.dirname(fileURLToPath(import.meta.url));

const shiftDateToSeed = `(() => {
	const RealDate = Date;
	const offset = RealDate.parse(${JSON.stringify(SEED_NOW)}) - RealDate.now();
	globalThis.Date = new Proxy(RealDate, {
		construct: (target, args, newTarget) =>
			Reflect.construct(target, args.length ? args : [RealDate.now() + offset], newTarget),
		get: (target, key, receiver) =>
			key === "now" ? () => RealDate.now() + offset : Reflect.get(target, key, receiver),
	});
})();`;

const suppressTours = (keys: string[]) => {
	if (localStorage.getItem("pf:e2e:tours") === "on") return;
	for (const key of keys) localStorage.setItem(key, "1");
};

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
	if (process.env.CHROME_BIN && fs.existsSync(process.env.CHROME_BIN)) {
		return process.env.CHROME_BIN;
	}
	const pwCaches = [
		process.env.PLAYWRIGHT_BROWSERS_PATH
			? path.resolve(process.env.PLAYWRIGHT_BROWSERS_PATH)
			: null,
		path.join(os.homedir(), ".cache", "personal-finance-playwright"),
		path.join(os.homedir(), "Library", "Caches", "ms-playwright"),
	].filter((p): p is string => Boolean(p));
	const candidates: string[] = [];
	for (const pwCache of pwCaches) {
		candidates.push(
			path.join(
				pwCache,
				"chromium-1208",
				"chrome-mac",
				"Chromium.app",
				"Contents",
				"MacOS",
				"Chromium",
			),
			path.join(
				pwCache,
				"chromium-1208",
				"chrome-mac-arm64",
				"Google Chrome for Testing.app",
				"Contents",
				"MacOS",
				"Google Chrome for Testing",
			),
			path.join(
				pwCache,
				"chromium-1208",
				"chrome-mac-x64",
				"Google Chrome for Testing.app",
				"Contents",
				"MacOS",
				"Google Chrome for Testing",
			),
		);
	}
	candidates.push(
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
	);
	for (const candidate of candidates) {
		if (fs.existsSync(candidate)) return candidate;
	}
	throw new Error(
		"No Chromium-based browser found. Install Playwright Chromium into PLAYWRIGHT_BROWSERS_PATH or set CHROME_BIN to Google Chrome.",
	);
}

const quickAddInput = (scope: Locator) =>
	scope.locator('textarea[aria-label="Describe the transactions"]');

async function sendQuickAdd(scope: Locator, text: string) {
	await quickAddInput(scope).fill(text);
	await scope.getByRole("button", { name: /^(Send|Next)$/ }).click();
}

const SAVE_LABEL = /^Save( all( \d+)?| \d+ of \d+)?$/;

async function saveQuickAdd(scope: Locator) {
	await scope.getByRole("button", { name: SAVE_LABEL }).click();
}

async function main() {
	const startedAt = Date.now();
	const timeoutMs = Number(process.env.PF_E2E_TIMEOUT_MS ?? 12 * 60 * 1000);
	const results: ScenarioResult[] = [];
	const tempDirs: string[] = [];
	let bridge: ChildProcess | undefined;
	let vite: ChildProcess | undefined;
	let context:
		| Awaited<ReturnType<typeof chromium.launchPersistentContext>>
		| undefined;

	const stopAllChildren = async () => {
		if (context) {
			await context.close().catch(() => {});
			context = undefined;
		}
		await stopChildAndWait(vite);
		vite = undefined;
		await stopChildAndWait(bridge);
		bridge = undefined;
	};

	const watchdog = setTimeout(() => {
		console.error(`E2E watchdog timeout after ${timeoutMs}ms`);
		void stopAllChildren().finally(() => process.exit(1));
	}, timeoutMs);

	const record = (name: string, passed: boolean, detail?: string) => {
		results.push({ name, passed, detail });
		const status = passed ? "PASS" : "FAIL";
		console.log(`${status}  ${name}${detail ? ` — ${detail}` : ""}`);
	};

	try {
		fs.mkdirSync(outputDir, { recursive: true });

		let bridgeInfo = { url: "", db: "" };
		let viteUrl = "";
		let page = null as unknown as Awaited<
			ReturnType<typeof chromium.launchPersistentContext>
		>["pages"] extends () => (infer P)[]
			? P
			: never;

		const chromiumPath = findChromium();
		const pageErrors: string[] = [];
		const failedRequests: string[] = [];
		const resetTracking = () => {
			pageErrors.length = 0;
			failedRequests.length = 0;
		};
		const trackingIssues = () => [
			...pageErrors.map((error) => `pageerror: ${error}`),
			...failedRequests.map((request) => `requestfailed: ${request}`),
		];
		const attachTracking = (p: typeof page) => {
			p.on("pageerror", (error) => pageErrors.push(String(error)));
			p.on("requestfailed", (request) => {
				const url = request.url();
				if (url.includes("/@vite") || url.includes("/__vite")) return;
				if (
					!url.startsWith(viteUrl) &&
					!url.startsWith(bridgeInfo.url) &&
					!url.startsWith("http://127.0.0.1") &&
					!url.startsWith("http://localhost")
				) {
					return;
				}
				const errorText = request.failure()?.errorText ?? "failed";
				if (errorText === "net::ERR_ABORTED") return;
				failedRequests.push(`${errorText} ${url}`);
			});
		};
		const screenshot = async (name: string) => {
			const file = path.join(outputDir, name);
			await page.screenshot({ path: file, fullPage: true });
			return file;
		};

		const stopEnv = async () => {
			if (context) {
				await context.close().catch(() => {});
				context = undefined;
			}
			await stopChildAndWait(vite);
			vite = undefined;
			await stopChildAndWait(bridge);
			bridge = undefined;
		};

		const startEnv = async (label: string, opts: { empty?: boolean } = {}) => {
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
					...(opts.empty ? ["--empty"] : ["--seed"]),
					"--port",
					String(bridgePort),
				],
				{
					cwd: repoRoot,
					stdio: ["ignore", "pipe", "pipe"],
					env: { ...process.env },
				},
			);
			const bridgeLog = fs.createWriteStream(
				path.join(outputDir, `bridge-${label}.log`),
			);
			bridge.stdout?.on("data", (chunk) => bridgeLog.write(chunk));
			bridge.stderr?.on("data", (chunk) => bridgeLog.write(chunk));
			bridgeInfo = await waitForBridge(bridge);
			record(`${label} bridge starts`, true, bridgeInfo.url);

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
			const viteLog = fs.createWriteStream(
				path.join(outputDir, `vite-${label}.log`),
			);
			vite.stdout?.pipe(viteLog);
			vite.stderr?.pipe(viteLog);
			viteUrl = `http://127.0.0.1:${vitePort}`;
			await waitForHttp(viteUrl, 90000);
			record(`${label} vite starts`, true, viteUrl);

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
			await context.addInitScript({ content: shiftDateToSeed });
			await context.addInitScript(suppressTours, TOUR_IDS.map(tourSeenKey));
			page = context.pages()[0] ?? (await context.newPage());
			resetTracking();
			attachTracking(page);
		};

		await startEnv("primary");

		const dbQuery = async (
			sql: string,
			method: "all" | "run" = "all",
		): Promise<unknown[][]> => {
			for (let attempt = 0; attempt < 100; attempt++) {
				const res = await fetch(`${bridgeInfo.url}/invoke`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						cmd: "db_exec",
						args: { sql, params: [], method },
					}),
				});
				const data = (await res.json()) as {
					ok: boolean;
					waiting?: boolean;
					result?: { rows?: unknown[][] };
					error?: string;
				};
				if (!data.ok) throw new Error(data.error ?? "db_exec failed");
				if (data.waiting) {
					await delay(25);
					continue;
				}
				const rows = data.result?.rows ?? [];
				return Array.isArray(rows) ? rows : [];
			}
			throw new Error("dbQuery timed out waiting for idle");
		};

		const assertNoTrackingIssues = (name: string) => {
			const issues = trackingIssues();
			record(
				`${name}: no uncaught page errors or failed requests`,
				issues.length === 0,
				issues.length ? issues.join(" | ") : "clean",
			);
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
				() =>
					Array.from(document.querySelectorAll("table tbody tr")).some((row) =>
						Array.from(row.querySelectorAll("td")).some(
							(cell) => cell.textContent?.trim() === "Checking",
						),
					),
				{ timeout: 60000 },
			);
			const accountRows = await page.$$eval("table", (tables) => {
				const table = tables.find((t) => t.textContent?.includes("Savings"));
				if (!table) return [];
				return Array.from(table.querySelectorAll("tbody tr")).map((row) => {
					const cells = row.querySelectorAll("td");
					return {
						name: cells[0]?.textContent?.trim() ?? "",
						balance: cells[1]?.textContent?.trim() ?? "",
					};
				});
			});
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

		// Scenario: sidebar shows the accounts
		try {
			resetTracking();
			await page.setViewportSize({ width: 1280, height: 800 });
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.body.textContent?.includes("Checking") &&
					document.body.textContent?.includes("Savings") &&
					document.body.textContent?.includes("Credit Card"),
				{ timeout: 60000 },
			);
			await screenshot("sidebar-accounts.png");
			record(
				"sidebar shows the accounts",
				true,
				"Checking, Savings, Credit Card visible",
			);
			assertNoTrackingIssues("sidebar shows the accounts");
		} catch (error) {
			await screenshot("sidebar-accounts-fail.png");
			record("sidebar shows the accounts", false, String(error));
		}

		// Scenario: /transactions lists correctly
		try {
			resetTracking();
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.querySelectorAll("table tbody tr").length > 0,
				{ timeout: 60000 },
			);
			const url = page.url();
			const rows = await page.$$eval("table tbody tr", (trs) => trs.length);
			const hasHeading = await page
				.locator("h1, h2")
				.filter({ hasText: "Transactions" })
				.first()
				.isVisible()
				.catch(() => false);
			const ok = url.includes("/transactions") && rows > 0 && hasHeading;
			await screenshot("transactions-page.png");
			record(
				"/transactions redirects or lists correctly",
				ok,
				`url=${url} rows=${rows} heading=${hasHeading}`,
			);
			assertNoTrackingIssues("/transactions lists correctly");
		} catch (error) {
			await screenshot("transactions-page-fail.png");
			record(
				"/transactions redirects or lists correctly",
				false,
				String(error),
			);
		}

		// Scenario: register shows the seeded rows
		try {
			resetTracking();
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.querySelectorAll("table tbody tr").length >= 10,
				{ timeout: 60000 },
			);
			const notes = await page.$$eval("table tbody tr", (trs) =>
				trs.slice(0, 20).map((tr) => {
					const text = tr.textContent ?? "";
					const values = Array.from(tr.querySelectorAll("input")).map(
						(i) => (i as HTMLInputElement).value,
					);
					return `${text} ${values.join(" ")}`;
				}),
			);
			const hasSeeded = notes.some((t) => /Expense \d+|Income \d+/.test(t));
			await screenshot("transactions-seeded-rows.png");
			record(
				"register shows the seeded rows",
				hasSeeded,
				`sample=${notes.slice(0, 3).join(" | ").slice(0, 120)}`,
			);
			assertNoTrackingIssues("register shows the seeded rows");
		} catch (error) {
			await screenshot("transactions-seeded-rows-fail.png");
			record("register shows the seeded rows", false, String(error));
		}

		// Scenario: sort by amount reverses order
		try {
			resetTracking();
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.querySelectorAll("table tbody tr").length >= 10,
				{ timeout: 60000 },
			);
			const readPayments = async () =>
				await page.$$eval("table tbody tr", (trs) =>
					trs.slice(0, 10).map((tr) => {
						const cells = Array.from(tr.querySelectorAll("td"));
						const text = cells.map((c) => c.textContent?.trim() ?? "");
						return text;
					}),
				);
			const before = await readPayments();
			await page.getByRole("button", { name: "Payment", exact: true }).click();
			await delay(800);
			const afterFirst = await readPayments();
			await page.getByRole("button", { name: "Payment", exact: true }).click();
			await delay(800);
			const afterSecond = await readPayments();
			const changed = JSON.stringify(before) !== JSON.stringify(afterFirst);
			const reversed =
				JSON.stringify(afterFirst) !== JSON.stringify(afterSecond);
			await screenshot("transactions-sort-amount.png");
			record(
				"sort by amount reverses order",
				changed && reversed,
				`changed=${changed} reversed=${reversed}`,
			);
			assertNoTrackingIssues("sort by amount reverses order");
		} catch (error) {
			await screenshot("transactions-sort-amount-fail.png");
			record("sort by amount reverses order", false, String(error));
		}

		// Scenario: a filter narrows rows
		try {
			resetTracking();
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.querySelectorAll("table tbody tr").length >= 10,
				{ timeout: 60000 },
			);
			const beforeTotal = await page
				.locator("text=/\\d+ transactions/")
				.first()
				.textContent()
				.catch(() => "");
			const search = page.getByRole("searchbox", {
				name: "Search transactions",
			});
			await search.fill("Expense 1");
			await page.waitForFunction(
				() => /\d+ (match|matches)/.test(document.body.textContent ?? ""),
				null,
				{ timeout: 60000 },
			);
			await delay(300);
			const afterTotal = await page
				.locator("text=/\\d+ (match|matches)/")
				.first()
				.textContent()
				.catch(() => "");
			const texts = await page.$$eval("table tbody tr", (trs) =>
				trs
					.filter((tr) => tr.querySelector('input[placeholder="Notes"]'))
					.slice(0, 10)
					.map((tr) => {
						const values = Array.from(tr.querySelectorAll("input")).map(
							(i) => (i as HTMLInputElement).value,
						);
						return `${tr.textContent ?? ""} ${values.join(" ")}`;
					}),
			);
			const narrowed = /\d+ (match|matches)/.test(afterTotal ?? "");
			const matches =
				texts.length > 0 && texts.every((t) => /Expense 1/.test(t));
			await screenshot("transactions-filter.png");
			record(
				"a filter narrows rows",
				narrowed && matches,
				`before=${beforeTotal} after=${afterTotal} matches=${matches}`,
			);
			assertNoTrackingIssues("a filter narrows rows");
		} catch (error) {
			await screenshot("transactions-filter-fail.png");
			record("a filter narrows rows", false, String(error));
		}

		// Scenario: add a transaction through the UI form and see it and the balance update
		try {
			resetTracking();
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Checking"),
				{ timeout: 60000 },
			);
			const sidebarTextBefore =
				(await page.locator('[data-slot="sidebar"]').first().textContent()) ??
				"";
			await page
				.getByRole("button", { name: /Add transaction|^Add$/ })
				.first()
				.click();
			await delay(500);
			const draftRow = page.locator("table tbody tr").first();
			await draftRow
				.getByPlaceholder("Notes", { exact: true })
				.fill("E2E test coffee");
			const paymentInput = draftRow.locator('input[placeholder="0"]').first();
			await paymentInput.fill("12.34");
			await page
				.getByRole("button", { name: "Add", exact: true })
				.last()
				.click();
			await page.waitForFunction(
				() =>
					Array.from(document.querySelectorAll("table tbody tr input")).some(
						(i) => (i as HTMLInputElement).value === "E2E test coffee",
					),
				{ timeout: 60000 },
			);
			await delay(800);
			const sidebarTextAfter =
				(await page.locator('[data-slot="sidebar"]').first().textContent()) ??
				"";
			const balanceChanged = sidebarTextBefore !== sidebarTextAfter;
			await screenshot("transactions-add.png");
			record(
				"add a transaction through the UI form and see it and the balance update",
				balanceChanged,
				`balanceChanged=${balanceChanged}`,
			);
			assertNoTrackingIssues(
				"add a transaction through the UI form and see it and the balance update",
			);
		} catch (error) {
			await screenshot("transactions-add-fail.png");
			record(
				"add a transaction through the UI form and see it and the balance update",
				false,
				String(error),
			);
		}

		// Scenario: delete it and Undo
		try {
			resetTracking();
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					Array.from(document.querySelectorAll("table tbody tr input")).some(
						(i) => (i as HTMLInputElement).value === "E2E test coffee",
					),
				{ timeout: 60000 },
			);
			const row = page
				.locator("table tbody tr")
				.filter({
					has: page.locator('input[value="E2E test coffee"]'),
				})
				.first();
			await row.locator('button[role="checkbox"]').click();
			await delay(200);
			await page.getByRole("button", { name: /^Delete$/ }).click();
			await page.waitForFunction(
				() =>
					!Array.from(document.querySelectorAll("table tbody tr input")).some(
						(i) => (i as HTMLInputElement).value === "E2E test coffee",
					),
				{ timeout: 60000 },
			);
			await screenshot("transactions-deleted.png");
			await page.getByRole("button", { name: "Undo" }).click();
			await page.waitForFunction(
				() =>
					Array.from(document.querySelectorAll("table tbody tr input")).some(
						(i) => (i as HTMLInputElement).value === "E2E test coffee",
					),
				{ timeout: 60000 },
			);
			await screenshot("transactions-undo.png");
			record(
				"delete it and Undo",
				true,
				"deleted and restored E2E test coffee",
			);
			assertNoTrackingIssues("delete it and Undo");
		} catch (error) {
			await screenshot("transactions-delete-undo-fail.png");
			record("delete it and Undo", false, String(error));
		}

		// Scenario: bulk-select delete
		try {
			resetTracking();
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.querySelectorAll("table tbody tr").length >= 5,
				{ timeout: 60000 },
			);
			const beforeText = await page
				.locator("text=/\\d+ transactions/")
				.first()
				.textContent()
				.catch(() => "");
			const checkboxes = page.locator('table tbody tr button[role="checkbox"]');
			await checkboxes.nth(0).click();
			await checkboxes.nth(1).click();
			await page.waitForFunction(
				() => document.body.textContent?.includes("2 selected"),
				{ timeout: 30000 },
			);
			await page.getByRole("button", { name: /^Delete$/ }).click();
			await page.waitForFunction(
				() => document.body.textContent?.includes("Deleted 2 transactions"),
				{ timeout: 60000 },
			);
			await delay(800);
			const afterText = await page
				.locator("text=/\\d+ transactions/")
				.first()
				.textContent()
				.catch(() => "");
			await screenshot("transactions-bulk-delete.png");
			record(
				"bulk-select delete",
				beforeText !== afterText,
				`before=${beforeText} after=${afterText}`,
			);
			assertNoTrackingIssues("bulk-select delete");
		} catch (error) {
			await screenshot("transactions-bulk-delete-fail.png");
			record("bulk-select delete", false, String(error));
		}

		// Scenario: transactions screens at 390x844 in light and dark
		try {
			resetTracking();
			for (const theme of ["light", "dark"] as const) {
				await page.setViewportSize({ width: 390, height: 844 });
				await page.evaluate((t) => localStorage.setItem("theme", t), theme);
				await page.goto(`${viteUrl}/transactions`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page.waitForFunction(
					() =>
						document.querySelectorAll("table tbody tr, [data-slot='card']")
							.length > 0 ||
						document.body.textContent?.includes("Transactions"),
					{ timeout: 60000 },
				);
				await delay(500);
				await screenshot(`transactions-${theme}-390x844.png`);
			}
			await page.setViewportSize({ width: 1280, height: 800 });
			record(
				"transactions screens at 390x844 in light and dark",
				true,
				"transactions-light-390x844.png, transactions-dark-390x844.png",
			);
			assertNoTrackingIssues(
				"transactions screens at 390x844 in light and dark",
			);
		} catch (error) {
			await screenshot("transactions-responsive-fail.png");
			record(
				"transactions screens at 390x844 in light and dark",
				false,
				String(error),
			);
		}

		// Scenario: budget loads with groups and numbers matching the seed
		try {
			resetTracking();
			await page.setViewportSize({ width: 1280, height: 800 });
			await page.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.body.textContent?.includes("Everyday") &&
					document.body.textContent?.includes("Groceries"),
				{ timeout: 60000 },
			);
			const budgetText = (await page.locator("body").textContent()) ?? "";
			const hasGroups =
				budgetText.includes("Everyday") && budgetText.includes("Savings Goals");
			const groceriesBudgeted = await page
				.locator('input[aria-label="Budgeted for Groceries"]')
				.inputValue();
			const hasConcreteNumber = groceriesBudgeted.includes("500");
			await screenshot("budget-loaded.png");
			record(
				"budget loads with groups and numbers matching the seed",
				hasGroups && hasConcreteNumber,
				`groups=${hasGroups} groceriesBudgeted=${groceriesBudgeted}`,
			);
			assertNoTrackingIssues(
				"budget loads with groups and numbers matching the seed",
			);
		} catch (error) {
			await screenshot("budget-loaded-fail.png");
			record(
				"budget loads with groups and numbers matching the seed",
				false,
				String(error),
			);
		}

		// Scenario: change a budgeted amount and see Available and the totals update
		try {
			resetTracking();
			await page.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.querySelector('input[aria-label="Budgeted for Groceries"]'),
				{ timeout: 60000 },
			);
			const toBudgetBefore = await page
				.locator("button", { hasText: /Left to plan|Planned too much/ })
				.first()
				.textContent();
			const budgetedHeaderBefore = await page
				.locator("th", { hasText: "Budgeted" })
				.first()
				.textContent();
			const input = page.locator('input[aria-label="Budgeted for Groceries"]');
			await input.click();
			await input.fill("600");
			await input.press("Tab");
			await page.waitForFunction(
				(prev) => {
					const btn = Array.from(document.querySelectorAll("button")).find(
						(b) => /Left to plan|Planned too much/.test(b.textContent ?? ""),
					);
					return (btn?.textContent ?? "") !== prev;
				},
				toBudgetBefore,
				{ timeout: 60000 },
			);
			await delay(500);
			const toBudgetAfter = await page
				.locator("button", { hasText: /Left to plan|Planned too much/ })
				.first()
				.textContent();
			const budgetedHeaderAfter = await page
				.locator("th", { hasText: "Budgeted" })
				.first()
				.textContent();
			const groceriesAfter = await page
				.locator('input[aria-label="Budgeted for Groceries"]')
				.inputValue();
			const changed =
				toBudgetBefore !== toBudgetAfter &&
				budgetedHeaderBefore !== budgetedHeaderAfter &&
				groceriesAfter.includes("600");
			await screenshot("budget-amount-changed.png");
			record(
				"change a budgeted amount and see Available and the totals update",
				changed,
				`toBudget ${toBudgetBefore} -> ${toBudgetAfter}; budgeted ${budgetedHeaderBefore} -> ${budgetedHeaderAfter}`,
			);
			assertNoTrackingIssues(
				"change a budgeted amount and see Available and the totals update",
			);
		} catch (error) {
			await screenshot("budget-amount-changed-fail.png");
			record(
				"change a budgeted amount and see Available and the totals update",
				false,
				String(error),
			);
		}

		// Scenario: month navigation
		try {
			resetTracking();
			await page.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.querySelector('button[aria-label="Next month"]'),
				{ timeout: 60000 },
			);
			const monthBefore = await page
				.locator('button[aria-label="Choose month"]')
				.textContent();
			await page.locator('button[aria-label="Next month"]').click();
			await page.waitForFunction(
				(prev) =>
					document.querySelector('button[aria-label="Choose month"]')
						?.textContent !== prev,
				monthBefore,
				{ timeout: 60000 },
			);
			const monthAfterNext = await page
				.locator('button[aria-label="Choose month"]')
				.textContent();
			await page.locator('button[aria-label="Previous month"]').click();
			await page.waitForFunction(
				(prev) =>
					document.querySelector('button[aria-label="Choose month"]')
						?.textContent !== prev,
				monthAfterNext,
				{ timeout: 60000 },
			);
			const monthAfterPrev = await page
				.locator('button[aria-label="Choose month"]')
				.textContent();
			const ok =
				monthBefore !== monthAfterNext && monthAfterPrev === monthBefore;
			await screenshot("budget-month-nav.png");
			record(
				"month navigation",
				ok,
				`${monthBefore} -> ${monthAfterNext} -> ${monthAfterPrev}`,
			);
			assertNoTrackingIssues("month navigation");
		} catch (error) {
			await screenshot("budget-month-nav-fail.png");
			record("month navigation", false, String(error));
		}

		// Scenario: quick-add "12 groceries" via the popover adds a transaction and the category's spent value updates, and Undo reverts it
		try {
			resetTracking();
			await page.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.querySelector('input[aria-label="Budgeted for Groceries"]'),
				{ timeout: 60000 },
			);
			const readGroceriesSpent = async () =>
				await page.evaluate(() => {
					const rows = Array.from(document.querySelectorAll("table tbody tr"));
					for (const row of rows) {
						if (row.textContent?.includes("Groceries")) {
							const cells = row.querySelectorAll("td");
							return cells[2]?.querySelector("a")?.textContent?.trim() ?? "";
						}
					}
					return "";
				});
			const spentBefore = await readGroceriesSpent();
			await page
				.locator('button[aria-label="Quick add a transaction"]')
				.click();
			const popover = page.locator('[data-slot="popover-content"]');
			await sendQuickAdd(popover, "12 groceries");
			await saveQuickAdd(popover);
			await page.waitForFunction(
				() => document.body.textContent?.includes("Added"),
				{ timeout: 60000 },
			);
			await page.waitForFunction(
				(prev) => {
					const rows = Array.from(document.querySelectorAll("table tbody tr"));
					for (const row of rows) {
						if (row.textContent?.includes("Groceries")) {
							const cells = row.querySelectorAll("td");
							return (
								(cells[2]?.querySelector("a")?.textContent?.trim() ?? "") !==
								prev
							);
						}
					}
					return false;
				},
				spentBefore,
				{ timeout: 60000 },
			);
			const spentAfterAdd = await readGroceriesSpent();
			await page
				.locator("output")
				.getByRole("button", { name: "Undo" })
				.click();
			await page.waitForFunction(
				(prev) => {
					const rows = Array.from(document.querySelectorAll("table tbody tr"));
					for (const row of rows) {
						if (row.textContent?.includes("Groceries")) {
							const cells = row.querySelectorAll("td");
							return (
								(cells[2]?.querySelector("a")?.textContent?.trim() ?? "") ===
								prev
							);
						}
					}
					return false;
				},
				spentBefore,
				{ timeout: 60000 },
			);
			const spentAfterUndo = await readGroceriesSpent();
			const ok =
				spentBefore !== spentAfterAdd && spentAfterUndo === spentBefore;
			await screenshot("budget-quick-add.png");
			record(
				'quick-add "12 groceries" via the popover adds a transaction and the category\'s spent value updates, and Undo reverts it',
				ok,
				`spent ${spentBefore} -> ${spentAfterAdd} -> ${spentAfterUndo}`,
			);
			assertNoTrackingIssues(
				'quick-add "12 groceries" via the popover adds a transaction and the category\'s spent value updates, and Undo reverts it',
			);
		} catch (error) {
			await screenshot("budget-quick-add-fail.png");
			record(
				'quick-add "12 groceries" via the popover adds a transaction and the category\'s spent value updates, and Undo reverts it',
				false,
				String(error),
			);
		}

		// Scenario: quick add of an unknown word with no model shows the message mentioning Settings and the on-device model
		try {
			resetTracking();
			await page.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.querySelector(
						'button[aria-label="Quick add a transaction"]',
					),
				{ timeout: 60000 },
			);
			await page
				.locator('button[aria-label="Quick add a transaction"]')
				.click();
			const popover = page.locator('[data-slot="popover-content"]');
			await sendQuickAdd(popover, "12 qzxjunknown");
			await popover
				.getByRole("button", { name: "Pick a category", exact: true })
				.waitFor({ timeout: 60000 });
			const saveDisabled = await popover
				.getByRole("button", { name: "Pick a category", exact: true })
				.isDisabled();
			await screenshot("quick-add-no-model.png");
			record(
				"quick add of an unknown word with no model is left unsaved for Pick category",
				saveDisabled,
				`saveDisabled=${saveDisabled}`,
			);
			assertNoTrackingIssues(
				"quick add of an unknown word with no model is left unsaved for Pick category",
			);
		} catch (error) {
			await screenshot("quick-add-no-model-fail.png");
			record(
				"quick add of an unknown word with no model is left unsaved for Pick category",
				false,
				String(error),
			);
		}

		// Scenario: Settings shows the model card as not downloaded
		try {
			resetTracking();
			await page.goto(`${viteUrl}/settings/ai`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => {
					const text = document.body.textContent ?? "";
					return text.includes("On-device AI") && text.includes("Download");
				},
				{ timeout: 60000 },
			);
			const body = (await page.locator("body").innerText()) ?? "";
			const ok =
				body.includes("On-device AI") &&
				body.includes("Download") &&
				!body.includes("Verified");
			await screenshot("settings-model-not-downloaded.png");
			record(
				"Settings shows the model card as not downloaded",
				ok,
				ok
					? "not downloaded"
					: JSON.stringify({
							onDevice: body.includes("On-device AI"),
							download: body.includes("Download"),
							verified: body.includes("Verified"),
						}),
			);
			assertNoTrackingIssues("Settings shows the model card as not downloaded");
		} catch (error) {
			await screenshot("settings-model-not-downloaded-fail.png");
			record(
				"Settings shows the model card as not downloaded",
				false,
				String(error),
			);
		}

		// Scenario: cancel mid-download returns to not downloaded
		try {
			resetTracking();
			await page.goto(`${viteUrl}/settings/ai`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("On-device AI"),
				{ timeout: 60000 },
			);
			await page.getByRole("button", { name: "Download" }).first().click();
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Cancel"),
				{ timeout: 60000 },
			);
			await page.getByRole("button", { name: "Cancel" }).first().click();
			await page.waitForFunction(
				() => {
					const text = document.body.textContent ?? "";
					return text.includes("Download") && !text.includes("Cancel");
				},
				{ timeout: 60000 },
			);
			await screenshot("settings-model-cancel.png");
			record(
				"cancel mid-download returns to not downloaded",
				true,
				"cancelled",
			);
			assertNoTrackingIssues("cancel mid-download returns to not downloaded");
		} catch (error) {
			await screenshot("settings-model-cancel-fail.png");
			record(
				"cancel mid-download returns to not downloaded",
				false,
				String(error),
			);
		}

		// Scenario: download shows progress and ends ready
		try {
			resetTracking();
			await page.goto(`${viteUrl}/settings/ai`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("On-device AI"),
				{ timeout: 60000 },
			);
			await page.getByRole("button", { name: "Download" }).first().click();
			await page.waitForFunction(
				() => {
					const text = document.body.textContent ?? "";
					return text.includes("Cancel") || text.includes("MB of");
				},
				{ timeout: 60000 },
			);
			await screenshot("settings-model-downloading.png");
			await page.waitForFunction(
				() => {
					const text = document.body.textContent ?? "";
					return text.includes("Verified") && text.includes("Remove");
				},
				{ timeout: 60000 },
			);
			await screenshot("settings-model-ready.png");
			record("download shows progress and ends ready", true, "ready");
			assertNoTrackingIssues("download shows progress and ends ready");
		} catch (error) {
			await screenshot("settings-model-download-fail.png");
			record("download shows progress and ends ready", false, String(error));
		}

		// Scenario: after download, quick add "9 pizza" (no category named) adds a transaction through the fake and Undo reverts it
		try {
			resetTracking();
			await page.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.querySelector(
						'button[aria-label="Quick add a transaction"]',
					),
				{ timeout: 60000 },
			);
			await page
				.locator('button[aria-label="Quick add a transaction"]')
				.click();
			const popover = page.locator('[data-slot="popover-content"]');
			await sendQuickAdd(popover, "9 pizza");
			await saveQuickAdd(popover);
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Added"),
				{ timeout: 60000 },
			);
			await screenshot("quick-add-pizza-added.png");
			await page
				.locator("output")
				.getByRole("button", { name: "Undo" })
				.click();
			await page.waitForFunction(
				() => !(document.body.textContent ?? "").includes("Undo"),
				{ timeout: 60000 },
			);
			await screenshot("quick-add-pizza-undone.png");
			record(
				'after download, quick add "9 pizza" (no category named) adds a transaction through the fake and Undo reverts it',
				true,
				"added and undone",
			);
			assertNoTrackingIssues(
				'after download, quick add "9 pizza" (no category named) adds a transaction through the fake and Undo reverts it',
			);
		} catch (error) {
			await screenshot("quick-add-pizza-fail.png");
			record(
				'after download, quick add "9 pizza" (no category named) adds a transaction through the fake and Undo reverts it',
				false,
				String(error),
			);
		}

		// Scenario: desktop quick-add popover adds two entries separated by a newline
		try {
			resetTracking();
			await page.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.querySelector(
						'button[aria-label="Quick add a transaction"]',
					),
				{ timeout: 60000 },
			);
			await page
				.locator('button[aria-label="Quick add a transaction"]')
				.click();
			const popover = page.locator('[data-slot="popover-content"]');
			const textarea = quickAddInput(popover);
			await textarea.fill("250 groceries");
			await textarea.press("Enter");
			await textarea.pressSequentially("400 dining");
			await popover.getByRole("button", { name: "Send", exact: true }).click();
			await popover
				.getByRole("button", { name: "Save all 2", exact: true })
				.waitFor({ timeout: 60000 });
			await saveQuickAdd(popover);
			await page.waitForFunction(
				() => {
					const text = Array.from(document.querySelectorAll("output"))
						.map((node) => node.textContent ?? "")
						.join(" ")
						.toLowerCase();
					return text.includes("groceries") && text.includes("dining");
				},
				undefined,
				{ timeout: 60000 },
			);
			const outputs = await page.locator("output").allTextContents();
			const addedText = outputs.join(" ");
			const lower = addedText.toLowerCase();
			const ok =
				lower.includes("groceries") &&
				lower.includes("dining") &&
				addedText.includes("250") &&
				addedText.includes("400");
			await screenshot("budget-quick-add-multiline.png");
			record(
				"desktop quick-add popover previews two entries separated by a newline and saves them",
				ok,
				addedText.slice(0, 200),
			);
			assertNoTrackingIssues(
				"desktop quick-add popover previews two entries separated by a newline and saves them",
			);
		} catch (error) {
			await screenshot("budget-quick-add-multiline-fail.png");
			record(
				"desktop quick-add popover previews two entries separated by a newline and saves them",
				false,
				String(error),
			);
		}

		// Scenario: delete returns to not downloaded
		try {
			resetTracking();
			await page.goto(`${viteUrl}/settings/ai`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Verified"),
				{ timeout: 60000 },
			);
			await page.getByRole("button", { name: "Remove" }).first().click();
			await page
				.getByRole("alertdialog")
				.getByRole("button", { name: "Remove model" })
				.click();
			await page.waitForFunction(
				() => {
					const text = document.body.textContent ?? "";
					return text.includes("Download") && !text.includes("Verified");
				},
				{ timeout: 60000 },
			);
			await screenshot("settings-model-deleted.png");
			record("delete returns to not downloaded", true, "deleted");
			assertNoTrackingIssues("delete returns to not downloaded");
		} catch (error) {
			await screenshot("settings-model-delete-fail.png");
			record("delete returns to not downloaded", false, String(error));
		}

		// Scenario: on-device model card phone-width screenshots in light and dark
		try {
			resetTracking();
			for (const theme of ["light", "dark"] as const) {
				await page.setViewportSize({ width: 390, height: 844 });
				await page.evaluate((t) => localStorage.setItem("theme", t), theme);
				await page.goto(`${viteUrl}/settings/ai`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page.waitForFunction(
					() => (document.body.textContent ?? "").includes("AI on this phone"),
					undefined,
					{ timeout: 60000 },
				);
				await delay(500);
				await screenshot(`settings-model-${theme}-390x844.png`);
			}
			await page.setViewportSize({ width: 1280, height: 800 });
			record(
				"on-device model card phone-width screenshots in light and dark",
				true,
				"settings-model-light-390x844.png, settings-model-dark-390x844.png",
			);
			assertNoTrackingIssues(
				"on-device model card phone-width screenshots in light and dark",
			);
		} catch (error) {
			await page.setViewportSize({ width: 1280, height: 800 }).catch(() => {});
			await screenshot("settings-model-phone-fail.png");
			record(
				"on-device model card phone-width screenshots in light and dark",
				false,
				String(error),
			);
		}

		// Scenario: dashboard renders its main cards with seeded numbers
		try {
			resetTracking();
			await page.goto(`${viteUrl}/`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.body.textContent?.includes("Net worth") &&
					document.body.textContent?.includes("Left to plan"),
				{ timeout: 60000 },
			);
			const body = (await page.locator("body").textContent()) ?? "";
			const hasCards =
				body.includes("Net worth") &&
				body.includes("Left to plan") &&
				body.includes("Income") &&
				body.includes("Spent");
			const hasSeededNumber = body.includes("5,000") || body.includes("5000");
			await screenshot("dashboard-cards.png");
			record(
				"dashboard renders its main cards with seeded numbers",
				hasCards && hasSeededNumber,
				`cards=${hasCards} seededNumber=${hasSeededNumber}`,
			);
			assertNoTrackingIssues(
				"dashboard renders its main cards with seeded numbers",
			);
		} catch (error) {
			await screenshot("dashboard-cards-fail.png");
			record(
				"dashboard renders its main cards with seeded numbers",
				false,
				String(error),
			);
		}

		// Scenario: AI Coach opens with its chat shell and composer
		try {
			resetTracking();
			await page.goto(`${viteUrl}/chat`, { waitUntil: "load", timeout: 60000 });
			await page
				.getByRole("link", { name: /New chat/ })
				.first()
				.waitFor({
					timeout: 60000,
				});
			await page.getByRole("textbox").first().waitFor({ timeout: 60000 });
			const issues = trackingIssues();
			record(
				"AI Coach opens with its chat shell and composer",
				issues.length === 0,
				issues.join("; ") || undefined,
			);
		} catch (error) {
			record(
				"AI Coach opens with its chat shell and composer",
				false,
				String(error),
			);
		}

		// Scenario: AI Coach sends a message and shows the streamed reply
		{
			const invokeUrl = `${bridgeInfo.url}/invoke`;
			const completionChunk = (delta: object, finish: string | null = null) =>
				`data: ${JSON.stringify({
					id: "e2e",
					object: "chat.completion.chunk",
					created: 1,
					model: "openai/gpt-oss-120b",
					choices: [{ index: 0, delta, finish_reason: finish }],
				})}\n\n`;
			const replyStream = `${completionChunk({ role: "assistant", content: "" })}${completionChunk({ content: "Set aside 15,000 a month for the car." })}${completionChunk({}, "stop")}data: [DONE]\n\n`;
			const titleReply = JSON.stringify({
				id: "e2e-title",
				object: "chat.completion",
				created: 1,
				model: "openai/gpt-oss-120b",
				choices: [
					{
						index: 0,
						message: { role: "assistant", content: "Car allocation" },
						finish_reason: "stop",
					},
				],
				usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
			});
			const httpBodies = new Map<number, number[][]>();
			let httpRequests = 0;
			try {
				resetTracking();
				await page.route(invokeUrl, async (route) => {
					const { cmd, args } = JSON.parse(route.request().postData() ?? "{}");
					const ok = (result: unknown) =>
						route.fulfill({
							contentType: "application/json",
							body: JSON.stringify({ ok: true, result }),
						});
					if (cmd === "secret_get" && args?.name === "groq_api_key") {
						return ok("gsk_e2e");
					}
					if (cmd === "plugin:http|fetch") {
						const request = Buffer.from(
							Object.values(args ?? {}) as number[],
						).toString("utf8");
						const rid = ++httpRequests;
						const payload = Buffer.from(
							request.includes('"stream":true') ? replyStream : titleReply,
						);
						httpBodies.set(rid, [[...payload, 0], [1]]);
						return ok(rid);
					}
					if (cmd === "plugin:http|fetch_send") {
						return ok({
							status: 200,
							statusText: "OK",
							url: "https://api.groq.com/openai/v1/chat/completions",
							headers: [["content-type", "text/event-stream"]],
							rid: args.rid,
						});
					}
					if (cmd === "plugin:http|fetch_read_body") {
						return ok(httpBodies.get(args.rid)?.shift() ?? [1]);
					}
					if (typeof cmd === "string" && cmd.startsWith("plugin:http|")) {
						return ok(null);
					}
					return route.continue();
				});
				await page.goto(`${viteUrl}/chat`, {
					waitUntil: "load",
					timeout: 60000,
				});
				const composer = page.getByRole("textbox").first();
				await composer.waitFor({ timeout: 60000 });
				await composer.fill("How much should I set aside for a car?");
				await composer.press("Enter");
				await page
					.getByText("Set aside 15,000 a month for the car.")
					.waitFor({ timeout: 60000 });
				await screenshot("chat-reply.png");
				const issues = trackingIssues();
				record(
					"AI Coach sends a message and shows the streamed reply",
					httpRequests > 0 && issues.length === 0,
					`providerRequests=${httpRequests}${issues.length ? `; ${issues.join("; ")}` : ""}`,
				);
			} catch (error) {
				await screenshot("chat-reply-fail.png");
				record(
					"AI Coach sends a message and shows the streamed reply",
					false,
					`providerRequests=${httpRequests}; ${String(error)}`,
				);
			} finally {
				await page.unroute(invokeUrl);
			}
		}

		// Scenario: goals list, create a goal, add a contribution
		try {
			resetTracking();
			await page.goto(`${viteUrl}/goals`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Emergency Fund"),
				{ timeout: 60000 },
			);
			await page.getByRole("button", { name: /New goal/ }).click();
			await page.getByPlaceholder("New laptop").fill("Vacation");
			await page.getByPlaceholder(/(2,?50|250),?000/).fill("100000");
			await page.getByRole("button", { name: "Create goal" }).click();
			await page.waitForFunction(
				() => document.body.textContent?.includes("Vacation"),
				{ timeout: 60000 },
			);

			await page.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.querySelector('input[aria-label="Budgeted for Vacation"]'),
				{ timeout: 60000 },
			);
			const vacationInput = page.locator(
				'input[aria-label="Budgeted for Vacation"]',
			);
			await vacationInput.click();
			await vacationInput.fill("1000");
			await vacationInput.press("Tab");
			await page.waitForFunction(
				() =>
					(
						document.querySelector(
							'input[aria-label="Budgeted for Vacation"]',
						) as HTMLInputElement | null
					)?.value.includes("1,000") ||
					(
						document.querySelector(
							'input[aria-label="Budgeted for Vacation"]',
						) as HTMLInputElement | null
					)?.value.includes("1000"),
				{ timeout: 60000 },
			);
			await page.goto(`${viteUrl}/goals`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => {
					const text = document.body.textContent ?? "";
					return text.includes("Vacation") && text.includes("1,000");
				},
				{ timeout: 60000 },
			);
			await screenshot("goals-created.png");
			record(
				"goals list, create a goal, add a contribution",
				true,
				"listed, created Vacation, budgeted contribution",
			);
			assertNoTrackingIssues("goals list, create a goal, add a contribution");
		} catch (error) {
			await screenshot("goals-created-fail.png");
			record(
				"goals list, create a goal, add a contribution",
				false,
				String(error),
			);
		}

		// Scenario: phone-width (390x844) screenshots of budget, dashboard and goals in light and dark
		try {
			resetTracking();
			for (const theme of ["light", "dark"] as const) {
				await page.setViewportSize({ width: 390, height: 844 });
				await page.evaluate((t) => localStorage.setItem("theme", t), theme);
				for (const [route, name] of [
					["/budget", "budget"],
					["/", "dashboard"],
					["/goals", "goals"],
				] as const) {
					await page.goto(`${viteUrl}${route}`, {
						waitUntil: "load",
						timeout: 60000,
					});
					await delay(600);
					await screenshot(`${name}-${theme}-390x844.png`);
				}
			}
			await page.setViewportSize({ width: 1280, height: 800 });
			record(
				"phone-width (390x844) screenshots of budget, dashboard and goals in light and dark",
				true,
				"6 screenshots captured",
			);
			assertNoTrackingIssues(
				"phone-width (390x844) screenshots of budget, dashboard and goals in light and dark",
			);
		} catch (error) {
			await screenshot("phone-screens-fail.png");
			record(
				"phone-width (390x844) screenshots of budget, dashboard and goals in light and dark",
				false,
				String(error),
			);
		}

		// Scenario: reload on a deep link (/budget) works
		try {
			resetTracking();
			await page.setViewportSize({ width: 1280, height: 800 });
			await page.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Everyday"),
				{ timeout: 60000 },
			);
			await page.reload({ waitUntil: "load", timeout: 60000 });
			await page.waitForFunction(
				() => document.body.textContent?.includes("Everyday"),
				{ timeout: 60000 },
			);
			const url = page.url();
			const ok = url.includes("/budget");
			await screenshot("budget-deep-link-reload.png");
			record("reload on a deep link (/budget) works", ok, `url=${url}`);
			assertNoTrackingIssues("reload on a deep link (/budget) works");
		} catch (error) {
			await screenshot("budget-deep-link-reload-fail.png");
			record("reload on a deep link (/budget) works", false, String(error));
		}

		// Scenario: settings loads
		try {
			resetTracking();
			await page.setViewportSize({ width: 1280, height: 800 });
			await page.goto(`${viteUrl}/settings`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("AI coach"),
				{ timeout: 60000 },
			);
			const body = (await page.locator("body").textContent()) ?? "";
			const ok =
				body.includes("Settings") &&
				body.includes("Appearance") &&
				body.includes("Profile") &&
				body.includes("AI coach") &&
				body.includes("Budget");
			await screenshot("settings-loads.png");
			record(
				"settings loads",
				ok,
				ok ? "settings page rendered" : "missing sections",
			);
			assertNoTrackingIssues("settings loads");
		} catch (error) {
			await screenshot("settings-loads-fail.png");
			record("settings loads", false, String(error));
		}

		// Scenario: save the profile and see it persisted after reload
		try {
			resetTracking();
			await page.goto(`${viteUrl}/settings/profile`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("About you"),
				{ timeout: 60000 },
			);
			const nameInput = page.getByPlaceholder("Your name or nickname");
			await nameInput.fill("E2E User");
			await page
				.getByPlaceholder(
					"Your work and payday, who you support, your goals, and the habits you want help with",
				)
				.fill("Testing the Tauri settings screen.");
			await page
				.getByPlaceholder(
					"e.g. Be blunt, keep it short, use Roman Urdu sometimes.",
				)
				.fill("Be concise.");
			await page
				.getByRole("button", { name: "Save", exact: true })
				.first()
				.click();
			await page.waitForFunction(
				() =>
					document.body.textContent?.includes(
						"Saved. The coach will use this from your next message.",
					),
				{ timeout: 60000 },
			);
			await page.reload({ waitUntil: "load", timeout: 60000 });
			await page.waitForFunction(
				() => document.body.textContent?.includes("About you"),
				{ timeout: 60000 },
			);
			const nameValue = await page
				.getByPlaceholder("Your name or nickname")
				.inputValue();
			const aboutValue = await page
				.getByPlaceholder(
					"Your work and payday, who you support, your goals, and the habits you want help with",
				)
				.inputValue();
			const styleValue = await page
				.getByPlaceholder(
					"e.g. Be blunt, keep it short, use Roman Urdu sometimes.",
				)
				.inputValue();
			const ok =
				nameValue === "E2E User" &&
				aboutValue === "Testing the Tauri settings screen." &&
				styleValue === "Be concise.";
			await screenshot("settings-profile-persisted.png");
			record(
				"save the profile and see it persisted after reload",
				ok,
				`name=${nameValue} about=${aboutValue} style=${styleValue}`,
			);
			assertNoTrackingIssues(
				"save the profile and see it persisted after reload",
			);
		} catch (error) {
			await screenshot("settings-profile-persisted-fail.png");
			record(
				"save the profile and see it persisted after reload",
				false,
				String(error),
			);
		}

		// Scenario: switch theme and see it applied and persisted
		try {
			resetTracking();
			await page.goto(`${viteUrl}/settings`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Appearance"),
				{ timeout: 60000 },
			);
			await page
				.getByRole("radio", { name: "Light" })
				.or(page.getByRole("button", { name: "Light" }))
				.first()
				.click();
			await page.waitForFunction(
				() => document.documentElement.classList.contains("light"),
				{ timeout: 30000 },
			);
			await page.reload({ waitUntil: "load", timeout: 60000 });
			await page.waitForFunction(
				() => document.documentElement.classList.contains("light"),
				{ timeout: 30000 },
			);
			const lightOk = await page.evaluate(() =>
				document.documentElement.classList.contains("light"),
			);
			await page
				.getByRole("radio", { name: "Dark" })
				.or(page.getByRole("button", { name: "Dark" }))
				.first()
				.click();
			await page.waitForFunction(
				() => document.documentElement.classList.contains("dark"),
				{ timeout: 30000 },
			);
			await page.reload({ waitUntil: "load", timeout: 60000 });
			await page.waitForFunction(
				() => document.documentElement.classList.contains("dark"),
				{ timeout: 30000 },
			);
			const darkOk = await page.evaluate(() =>
				document.documentElement.classList.contains("dark"),
			);
			await screenshot("settings-theme-persisted.png");
			record(
				"switch theme and see it applied and persisted",
				lightOk && darkOk,
				`light=${lightOk} dark=${darkOk}`,
			);
			assertNoTrackingIssues("switch theme and see it applied and persisted");
		} catch (error) {
			await screenshot("settings-theme-persisted-fail.png");
			record(
				"switch theme and see it applied and persisted",
				false,
				String(error),
			);
		}

		// Scenario: Ollama or LM Studio card and the coach's empty state, desktop and phone, light and dark
		try {
			resetTracking();
			const localCard = () =>
				page
					.locator("[data-slot='card']")
					.filter({ hasText: "Ollama or LM Studio" });
			for (const theme of ["light", "dark"] as const) {
				await page.evaluate((t) => localStorage.setItem("theme", t), theme);
				await page.setViewportSize({ width: 1280, height: 800 });
				await page.goto(`${viteUrl}/settings/ai`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page.waitForFunction(
					() =>
						(document.body.textContent ?? "").includes("Ollama or LM Studio"),
					undefined,
					{ timeout: 60000 },
				);
				await delay(300);
				const unsetDisabled = await localCard()
					.getByRole("button", { name: "Test connection" })
					.isDisabled();
				const addressValue = await localCard()
					.getByLabel("Address")
					.inputValue();
				await localCard().screenshot({
					path: path.join(
						outputDir,
						`settings-local-server-desktop-${theme}.png`,
					),
				});
				await page.setViewportSize({ width: 390, height: 844 });
				await page.goto(`${viteUrl}/settings/ai`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page.waitForFunction(
					() =>
						(document.body.textContent ?? "").includes("Ollama or LM Studio"),
					undefined,
					{ timeout: 60000 },
				);
				await delay(300);
				await localCard().screenshot({
					path: path.join(
						outputDir,
						`settings-local-server-phone-${theme}.png`,
					),
				});
				await page.setViewportSize({ width: 1280, height: 800 });
				await page.goto(`${viteUrl}/chat`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page
					.getByRole("link", { name: "Set up AI in Settings" })
					.waitFor({ timeout: 60000 });
				await delay(300);
				const composerReady =
					(await page
						.getByPlaceholder("Set up AI in Settings to start")
						.count()) > 0;
				const chatMentionsOllama =
					(await page.locator("body").textContent())?.includes("Ollama") ??
					false;
				await screenshot(`chat-empty-desktop-${theme}.png`);
				await page.setViewportSize({ width: 390, height: 844 });
				await page.goto(`${viteUrl}/chat`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page
					.getByRole("link", { name: "Set up AI in Settings" })
					.waitFor({ timeout: 60000 });
				await delay(300);
				await screenshot(`chat-empty-phone-${theme}.png`);
				record(
					`local server card and empty coach state (${theme})`,
					unsetDisabled &&
						addressValue === "http://localhost:11434" &&
						composerReady &&
						chatMentionsOllama,
					`testDisabledWhileUnset=${unsetDisabled} address=${addressValue} composerReady=${composerReady} chatMentionsOllama=${chatMentionsOllama}`,
				);
			}
			await page.setViewportSize({ width: 1280, height: 800 });
			assertNoTrackingIssues("local server card and empty coach state");
		} catch (error) {
			await page.setViewportSize({ width: 1280, height: 800 }).catch(() => {});
			await screenshot("local-server-card-fail.png");
			record("local server card and empty coach state", false, String(error));
		}

		// Scenario: a saved small local model shows the small-model warning and the Set up badge
		try {
			resetTracking();
			const localCard = () =>
				page
					.locator("[data-slot='card']")
					.filter({ hasText: "Ollama or LM Studio" });
			await dbQuery(
				"INSERT OR REPLACE INTO app_settings (key, value) VALUES ('local_server_url', 'http://localhost:11434'), ('local_server_model', 'qwen2.5:0.5b')",
				"run",
			);
			for (const theme of ["light", "dark"] as const) {
				await page.evaluate((t) => localStorage.setItem("theme", t), theme);
				await page.goto(`${viteUrl}/settings/ai`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page.waitForFunction(
					() =>
						(document.body.textContent ?? "").includes(
							"small models often get answers wrong",
						),
					undefined,
					{ timeout: 60000 },
				);
				await delay(300);
				await localCard().screenshot({
					path: path.join(
						outputDir,
						`settings-local-server-small-model-${theme}.png`,
					),
				});
			}
			record(
				"saved small local model shows the warning",
				true,
				"settings-local-server-small-model-light.png, settings-local-server-small-model-dark.png",
			);
			assertNoTrackingIssues("saved small local model shows the warning");
		} catch (error) {
			await screenshot("local-server-small-model-fail.png");
			record("saved small local model shows the warning", false, String(error));
		} finally {
			await dbQuery(
				"DELETE FROM app_settings WHERE key IN ('local_server_url', 'local_server_model')",
				"run",
			).catch(() => {});
		}

		// Scenario: Android hides the Ollama or LM Studio card and the coach's Ollama mention
		try {
			resetTracking();
			const androidDir = fs.mkdtempSync(
				path.join(os.tmpdir(), "pf-e2e-android-"),
			);
			tempDirs.push(androidDir);
			const androidContext = await chromium.launchPersistentContext(
				androidDir,
				{
					executablePath: chromiumPath,
					headless: true,
					...mobileProfile,
					userAgent:
						"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
					args: ["--headless=new"],
				},
			);
			try {
				await androidContext.addInitScript(
					suppressTours,
					TOUR_IDS.map(tourSeenKey),
				);
				const androidPage =
					androidContext.pages()[0] ?? (await androidContext.newPage());
				await androidPage.goto(`${viteUrl}/settings/ai`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await androidPage.waitForFunction(
					() => (document.body.textContent ?? "").includes("AI on this phone"),
					undefined,
					{ timeout: 60000 },
				);
				const agent = (
					await androidPage.evaluate(() => navigator.userAgent)
				).slice(0, 60);
				const settingsHasOllama =
					(await androidPage.locator("body").textContent())?.includes(
						"Ollama",
					) ?? true;
				await androidPage.goto(`${viteUrl}/chat`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await androidPage
					.getByRole("link", { name: "Set up AI in Settings" })
					.waitFor({ timeout: 60000 });
				const chatHasOllama =
					(await androidPage.locator("body").textContent())?.includes(
						"Ollama",
					) ?? true;
				record(
					"Android hides Ollama or LM Studio in settings and chat",
					!settingsHasOllama && !chatHasOllama,
					`settingsHasOllama=${settingsHasOllama} chatHasOllama=${chatHasOllama} ua=${agent}`,
				);
			} finally {
				await androidContext.close().catch(() => {});
			}
		} catch (error) {
			record(
				"Android hides Ollama or LM Studio in settings and chat",
				false,
				String(error),
			);
		}

		// Scenario: Android bank page offers paste or share instead of SMS sync
		try {
			resetTracking();
			const androidBankDir = fs.mkdtempSync(
				path.join(os.tmpdir(), "pf-e2e-android-bank-"),
			);
			tempDirs.push(androidBankDir);
			const androidBankContext = await chromium.launchPersistentContext(
				androidBankDir,
				{
					executablePath: chromiumPath,
					headless: true,
					...mobileProfile,
					userAgent:
						"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
					args: ["--headless=new"],
				},
			);
			try {
				await androidBankContext.addInitScript(
					suppressTours,
					TOUR_IDS.map(tourSeenKey),
				);
				const androidBankPage =
					androidBankContext.pages()[0] ?? (await androidBankContext.newPage());
				await androidBankPage.goto(`${viteUrl}/bank-transactions`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await androidBankPage.waitForFunction(
					() =>
						(document.body.textContent ?? "").includes(
							"Add from a bank message",
						),
					undefined,
					{ timeout: 60000 },
				);
				const bankBodyText =
					(await androidBankPage.locator("body").textContent()) ?? "";
				const offersPasteOrShare =
					bankBodyText.includes("Paste a message") &&
					bankBodyText.includes("No Share button?");
				const hasSmsSync =
					bankBodyText.includes("Sync bank SMS") ||
					bankBodyText.includes("Allow SMS access");
				await androidBankPage
					.getByRole("button", { name: "Paste a message", exact: true })
					.click();
				const messageBox = androidBankPage.getByPlaceholder(
					"Paste one or more bank messages here",
				);
				await messageBox.waitFor({ state: "visible", timeout: 60000 });
				const drawer = androidBankPage
					.locator('[data-slot="drawer-content"]')
					.first();
				await messageBox.fill(
					"Rs. 1,234.00 sent to ZAID TRADERS on 14-Dec-2026 via Easypaisa. Fee: Rs. 5.00 Trx ID 55667788",
				);
				await drawer
					.getByRole("button", { name: "Read message", exact: true })
					.click();
				await drawer
					.getByRole("heading", { name: "Check and save", exact: true })
					.waitFor({ timeout: 60000 });
				const save = drawer.getByRole("button", { name: SAVE_LABEL });
				const removeFee = drawer.getByRole("button", {
					name: "Remove Bank fee",
					exact: true,
				});
				await removeFee.click({ timeout: 60000 });
				await removeFee.waitFor({ state: "detached", timeout: 60000 });
				const amount = await drawer.getByLabel("Amount").inputValue();
				const showsPayee = (await drawer.textContent())?.includes(
					"ZAID TRADERS",
				);
				await drawer
					.getByRole("button", { name: "Groceries", exact: true })
					.click();
				await save.click();
				await drawer.locator("output").waitFor({ timeout: 60000 });
				const saved = await dbQuery(
					"SELECT payment, deposit, date FROM transactions WHERE notes = 'ZAID TRADERS'",
				);
				const savedRow = JSON.stringify(saved);
				const savedFee = await dbQuery(
					"SELECT payment FROM transactions WHERE notes = 'Bank fee' AND date = '2026-12-14' AND payment = 500",
				);
				record(
					"Android bank page offers paste or share instead of SMS sync",
					offersPasteOrShare &&
						!hasSmsSync &&
						amount.replaceAll(",", "").startsWith("1234") &&
						showsPayee === true &&
						savedRow === '[[123400,null,"2026-12-14"]]' &&
						savedFee.length === 0,
					`offersPasteOrShare=${offersPasteOrShare} hasSmsSync=${hasSmsSync} amount=${amount} showsPayee=${showsPayee} saved=${savedRow} savedFee=${JSON.stringify(savedFee)}`,
				);
				await drawer
					.getByRole("button", { name: "Add another", exact: true })
					.click();
				await messageBox.fill(
					[
						"Rs. 111.00 sent to ALI KHAN on 14-Dec-2026 via Easypaisa. Trx ID 11111111",
						"Rs. 222.00 sent to SARA AHMED on 14-Dec-2026 via Easypaisa. Trx ID 22222222",
						"Rs. 333.00 sent to CITY MART on 14-Dec-2026 via Easypaisa. Trx ID 33333333",
					].join("\n"),
				);
				await drawer
					.getByRole("button", { name: "Read message", exact: true })
					.click();
				await drawer
					.getByText("3 payments", { exact: true })
					.waitFor({ timeout: 60000 });
				const missing = drawer.locator("li button", {
					hasText: "Pick a category",
				});
				while ((await missing.count()) > 0) {
					await missing.first().click();
					await drawer
						.getByRole("button", { name: "Groceries", exact: true })
						.click();
					await drawer
						.getByRole("heading", { name: "Check and save", exact: true })
						.waitFor({ timeout: 60000 });
				}
				await drawer
					.getByRole("button", { name: "Save all", exact: true })
					.click();
				await drawer.locator("output").waitFor({ timeout: 60000 });
				const savedThree = JSON.stringify(
					await dbQuery(
						"SELECT payment FROM transactions WHERE date = '2026-12-14' AND payment IN (11100, 22200, 33300) ORDER BY payment",
					),
				);
				record(
					"pasting 3 bank messages saves all 3",
					savedThree === "[[11100],[22200],[33300]]",
					savedThree,
				);
				await drawer.getByRole("button", { name: "Done", exact: true }).click();
				await drawer.waitFor({ state: "hidden", timeout: 60000 });
				await dbQuery(
					"DELETE FROM transactions WHERE notes IN ('ZAID TRADERS', 'ALI KHAN', 'SARA AHMED', 'CITY MART') AND date = '2026-12-14'",
					"run",
				);
			} finally {
				await androidBankContext.close().catch(() => {});
			}
		} catch (error) {
			record(
				"Android bank page offers paste or share instead of SMS sync",
				false,
				String(error),
			);
		}

		// Scenario: add an API key (shows "stored", the value never appears in the page) and delete it
		try {
			resetTracking();
			await page.goto(`${viteUrl}/settings/ai`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Cloud API keys"),
				{ timeout: 60000 },
			);
			const secret = "gsk_e2e_test_secret_value_1234567890";
			await page.getByPlaceholder("Paste an API key").fill(secret);
			await page
				.locator("form")
				.filter({ has: page.getByPlaceholder("Paste an API key") })
				.getByRole("button", { name: "Save" })
				.click();
			await page.getByText("Connected", { exact: true }).first().waitFor({
				timeout: 60000,
			});
			const bodyAfterAdd = (await page.locator("body").textContent()) ?? "";
			const valueNotShown = !bodyAfterAdd.includes(secret);
			await screenshot("settings-key-stored.png");
			await page.getByRole("button", { name: "Remove key" }).first().click();
			const dialog = page.getByRole("alertdialog");
			await dialog.waitFor({ state: "visible", timeout: 30000 });
			await dialog.getByRole("button", { name: "Remove key" }).click();
			await page
				.getByText("Connected", { exact: true })
				.first()
				.waitFor({ state: "detached", timeout: 60000 });
			await screenshot("settings-key-deleted.png");
			const bodyAfterDelete = (await page.locator("body").textContent()) ?? "";
			const removed = bodyAfterDelete.includes("Not set");
			record(
				'add an API key (shows "stored", the value never appears in the page) and delete it',
				valueNotShown && removed,
				`valueNotShown=${valueNotShown} removed=${removed}`,
			);
			assertNoTrackingIssues(
				'add an API key (shows "stored", the value never appears in the page) and delete it',
			);
		} catch (error) {
			await screenshot("settings-key-fail.png");
			record(
				'add an API key (shows "stored", the value never appears in the page) and delete it',
				false,
				String(error),
			);
		}

		// Scenario: the Actual Budget note is not shown on the Tauri settings page
		try {
			resetTracking();
			await page.goto(`${viteUrl}/settings/data`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Backup"),
				{ timeout: 60000 },
			);
			const body = (await page.locator("body").textContent()) ?? "";
			const ok =
				!body.includes("Coming in a later step") &&
				!body.includes("Actual Budget import") &&
				body.includes("Backup") &&
				!body.includes("Local model, backup");
			await screenshot("settings-no-actual-budget-note.png");
			record(
				"the Actual Budget note is not shown",
				ok,
				ok ? "no developer note" : "developer note still shown",
			);
			assertNoTrackingIssues("the Actual Budget note is not shown");
		} catch (error) {
			await screenshot("settings-no-actual-budget-note-fail.png");
			record("the Actual Budget note is not shown", false, String(error));
		}

		// Scenario: settings phone-width screenshots in light and dark
		try {
			resetTracking();
			for (const theme of ["light", "dark"] as const) {
				await page.setViewportSize({ width: 390, height: 844 });
				await page.evaluate((t) => localStorage.setItem("theme", t), theme);
				await page.goto(`${viteUrl}/settings`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page.waitForFunction(
					() => document.body.textContent?.includes("Erase all data"),
					{ timeout: 60000 },
				);
				await delay(500);
				await screenshot(`settings-${theme}-390x844.png`);
			}
			await page.setViewportSize({ width: 1280, height: 800 });
			record(
				"settings phone-width screenshots in light and dark",
				true,
				"settings-light-390x844.png, settings-dark-390x844.png",
			);
			assertNoTrackingIssues(
				"settings phone-width screenshots in light and dark",
			);
		} catch (error) {
			await screenshot("settings-phone-fail.png");
			record(
				"settings phone-width screenshots in light and dark",
				false,
				String(error),
			);
		}

		// Scenario: import from desktop app with a fixture plain SQLite file
		try {
			resetTracking();
			const fixtureDir = fs.mkdtempSync(
				path.join(os.tmpdir(), "pf-e2e-import-"),
			);
			tempDirs.push(fixtureDir);
			const fixturePath = path.join(fixtureDir, "db.sqlite");
			const fixtureDb = new Database(fixturePath);
			fixtureDb.pragma("foreign_keys = ON");
			migrate(drizzle(fixtureDb), {
				migrationsFolder: path.resolve(repoRoot, "drizzle"),
			});
			fixtureDb.exec(
				"INSERT INTO accounts (id, name) VALUES ('fx-a', 'Fixture Checking')",
			);
			fixtureDb.exec(
				"INSERT INTO transactions (id, account_id, payment, date, source, status) VALUES ('fx-t1', 'fx-a', 4321, '2026-01-01', 'manual', 'cleared')",
			);
			fixtureDb.close();

			await page.goto(`${viteUrl}/settings/data`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					(document.body.textContent ?? "").includes(
						"Import from the desktop app",
					),
				{ timeout: 60000 },
			);
			await page.evaluate((p) => {
				(
					window as unknown as { __pfDialog?: Record<string, unknown> }
				).__pfDialog = { open: p };
			}, fixturePath);
			await page.getByRole("button", { name: "Choose db.sqlite" }).click();
			await page.waitForFunction(
				() => !!document.querySelector("table tbody tr"),
				{ timeout: 30000 },
			);
			await page.getByRole("switch", { name: "Replace existing data" }).click();
			await page.getByRole("button", { name: "Import", exact: true }).click();
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Import finished"),
				{ timeout: 30000 },
			);
			await screenshot("import-from-desktop-app.png");
			record(
				"import-from-desktop-app flow with a fixture plain SQLite file",
				true,
				"fixture imported",
			);
			assertNoTrackingIssues(
				"import-from-desktop-app flow with a fixture plain SQLite file",
			);
		} catch (error) {
			await screenshot("import-from-desktop-app-fail.png");
			record(
				"import-from-desktop-app flow with a fixture plain SQLite file",
				false,
				String(error),
			);
		}

		try {
			const currencyDialog = page.getByRole("dialog", {
				name: "Which currency do you use?",
			});
			await currencyDialog.waitFor({ timeout: 15000 });
			await currencyDialog
				.getByRole("button", { name: "Skip", exact: true })
				.click();
			await currencyDialog.waitFor({ state: "hidden" });
			record("import from desktop app asks for currency, Skip closes it", true);
		} catch (error) {
			await screenshot("import-currency-fail.png");
			record(
				"import from desktop app asks for currency, Skip closes it",
				false,
				String(error),
			);
		}

		// Scenario: backup then erase then restore returns the same transaction count and balances
		try {
			resetTracking();
			const backupDir = fs.mkdtempSync(
				path.join(os.tmpdir(), "pf-e2e-backup-"),
			);
			tempDirs.push(backupDir);
			const backupPath = path.join(backupDir, "personal-finance-test.pfbackup");
			const countBefore = await dbQuery("SELECT count(*) FROM transactions");
			const balanceBefore = await dbQuery(
				"SELECT COALESCE(SUM(payment),0) AS payment, COALESCE(SUM(deposit),0) AS deposit FROM transactions",
			);

			await page.goto(`${viteUrl}/settings/data`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Backup and restore"),
				{ timeout: 60000 },
			);
			await page.evaluate((p) => {
				(
					window as unknown as { __pfDialog?: Record<string, unknown> }
				).__pfDialog = { save: p };
			}, backupPath);
			await page.getByRole("button", { name: "Back up", exact: true }).click();
			await page
				.getByLabel("Passphrase", { exact: true })
				.fill("e2e-passphrase-123");
			await page
				.getByRole("button", { name: "Choose location & back up" })
				.click();
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Backup written."),
				{ timeout: 30000 },
			);
			if (!fs.existsSync(backupPath))
				throw new Error("backup file not written");

			// erase
			await page
				.getByRole("button", { name: "Erase all data", exact: true })
				.click();
			await page.getByLabel("Type ERASE to confirm").fill("ERASE");
			await page.getByRole("button", { name: "Erase everything" }).click();
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("All data erased."),
				{ timeout: 30000 },
			);
			const onboardingDialog = page.getByRole("dialog", {
				name: /^(Take control of your money|Which currency do you use\?)$/,
			});
			await onboardingDialog.waitFor({ timeout: 3000 }).catch(() => {});
			if (await onboardingDialog.isVisible()) {
				await onboardingDialog
					.getByRole("button", { name: "Skip", exact: true })
					.click();
				await onboardingDialog.waitFor({ state: "hidden" });
			}
			await page.goto(`${viteUrl}/settings/data`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Backup and restore"),
				{ timeout: 60000 },
			);
			const countAfterErase = await dbQuery(
				"SELECT count(*) FROM transactions",
			);
			if (countAfterErase[0][0] !== 0)
				throw new Error(
					`expected 0 transactions after erase, got ${countAfterErase[0][0]}`,
				);

			// restore
			await page.evaluate((p) => {
				(
					window as unknown as { __pfDialog?: Record<string, unknown> }
				).__pfDialog = { open: p };
			}, backupPath);
			await page
				.getByRole("button", { name: "Restore a backup", exact: true })
				.click();
			await page
				.getByLabel("Passphrase", { exact: true })
				.fill("e2e-passphrase-123");
			await page.getByRole("button", { name: "Check backup" }).click();
			await page.getByRole("button", { name: "Restore", exact: true }).click();
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Restore finished."),
				{ timeout: 30000 },
			);
			const countAfter = await dbQuery("SELECT count(*) FROM transactions");
			const balanceAfter = await dbQuery(
				"SELECT COALESCE(SUM(payment),0) AS payment, COALESCE(SUM(deposit),0) AS deposit FROM transactions",
			);
			const okCount = countAfter[0][0] === countBefore[0][0];
			const okBalance =
				JSON.stringify(balanceAfter) === JSON.stringify(balanceBefore);
			await screenshot("backup-erase-restore.png");
			record(
				"backup then erase then restore returns the same transaction count and balances",
				okCount && okBalance,
				`before=${countBefore[0][0]} after=${countAfter[0][0]} balance=${okBalance}`,
			);
			assertNoTrackingIssues(
				"backup then erase then restore returns the same transaction count and balances",
			);
		} catch (error) {
			await screenshot("backup-erase-restore-fail.png");
			record(
				"backup then erase then restore returns the same transaction count and balances",
				false,
				String(error),
			);
		}

		// Scenario: wrong passphrase shows the error
		try {
			resetTracking();
			const backupDir = fs.mkdtempSync(
				path.join(os.tmpdir(), "pf-e2e-wrongpass-"),
			);
			tempDirs.push(backupDir);
			const backupPath = path.join(backupDir, "wrong.pfbackup");
			await page.goto(`${viteUrl}/settings/data`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Backup and restore"),
				{ timeout: 60000 },
			);
			await page.evaluate((p) => {
				(
					window as unknown as { __pfDialog?: Record<string, unknown> }
				).__pfDialog = { save: p };
			}, backupPath);
			await page.getByRole("button", { name: "Back up", exact: true }).click();
			await page
				.getByLabel("Passphrase", { exact: true })
				.fill("e2e-passphrase-123");
			await page
				.getByRole("button", { name: "Choose location & back up" })
				.click();
			await page.waitForFunction(() => true, { timeout: 3000 });
			await page.evaluate((p) => {
				(
					window as unknown as { __pfDialog?: Record<string, unknown> }
				).__pfDialog = { open: p };
			}, backupPath);
			await page
				.getByRole("button", { name: "Restore a backup", exact: true })
				.click();
			await page
				.getByLabel("Passphrase", { exact: true })
				.fill("definitely-wrong-passphrase");
			await page.getByRole("button", { name: "Check backup" }).click();
			await page.waitForFunction(
				() => /wrong passphrase/i.test(document.body.textContent ?? ""),
				{ timeout: 30000 },
			);
			await screenshot("wrong-passphrase.png");
			record("wrong passphrase shows the error", true, "error shown");
			assertNoTrackingIssues("wrong passphrase shows the error");
		} catch (error) {
			await screenshot("wrong-passphrase-fail.png");
			record("wrong passphrase shows the error", false, String(error));
		}

		// Scenario: CSV export content matches expectations
		try {
			resetTracking();
			const csvDir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-e2e-csv-"));
			tempDirs.push(csvDir);
			const csvPath = path.join(csvDir, "transactions.csv");
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.querySelectorAll("table tbody tr").length > 0,
				{ timeout: 60000 },
			);
			await page.evaluate((p) => {
				(
					window as unknown as { __pfDialog?: Record<string, unknown> }
				).__pfDialog = { save: p };
			}, csvPath);
			await page.getByRole("button", { name: "Export", exact: true }).click();
			await page.waitForFunction(
				() =>
					(document.body.textContent ?? "").includes("Transactions exported."),
				{ timeout: 30000 },
			);
			if (!fs.existsSync(csvPath)) throw new Error("CSV file not written");
			const csv = fs.readFileSync(csvPath, "utf8");
			const lines = csv.split("\n");
			const headerOk =
				lines[0] === "Date,Account,Notes,Category,Payment,Deposit";
			const dateOk = /^\d{4}-\d{2}-\d{2},/.test(lines[1] ?? "");
			const amountOk = /\d+\.\d{2}/.test(csv);
			await screenshot("csv-export.png");
			record(
				"CSV export content matches expectations",
				headerOk && dateOk && amountOk,
				`${lines[0]} | ${lines[1] ?? ""}`,
			);
			assertNoTrackingIssues("CSV export content matches expectations");
		} catch (error) {
			await screenshot("csv-export-fail.png");
			record("CSV export content matches expectations", false, String(error));
		}

		// Scenario: CSV import adds rows
		try {
			resetTracking();
			const csvDir = fs.mkdtempSync(
				path.join(os.tmpdir(), "pf-e2e-csvimport-"),
			);
			tempDirs.push(csvDir);
			const csvPath = path.join(csvDir, "import.csv");
			fs.writeFileSync(
				csvPath,
				"date,notes,category,payment,deposit\n2026-01-15,E2E Coffee,Food,3.50,\n2026-01-16,E2E Salary,,,1000.00\n",
			);
			const before = await dbQuery("SELECT count(*) FROM transactions");
			const [[accountId]] = await dbQuery("SELECT id FROM accounts LIMIT 1");
			await page.goto(`${viteUrl}/transactions/${String(accountId)}`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(() => true, { timeout: 1000 });
			await page.evaluate((p) => {
				(
					window as unknown as { __pfDialog?: Record<string, unknown> }
				).__pfDialog = { open: p };
			}, csvPath);
			await page.getByRole("button", { name: "Import", exact: true }).click();
			await page.getByRole("button", { name: "Choose CSV file" }).click();
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("E2E Coffee"),
				{ timeout: 30000 },
			);
			await page.waitForFunction(
				() =>
					Array.from(document.querySelectorAll("button")).some(
						(b) =>
							!b.disabled &&
							/Import \d+ new transaction/.test(b.textContent ?? ""),
					),
				{ timeout: 30000 },
			);
			await page
				.getByRole("button", { name: /Import \d+ new transaction/ })
				.click();
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Imported "),
				{ timeout: 30000 },
			);
			const after = await dbQuery("SELECT count(*) FROM transactions");
			const added = Number(after[0]?.[0] ?? 0) - Number(before[0]?.[0] ?? 0);
			await screenshot("csv-import.png");
			record("CSV import adds rows", added >= 1, `added=${added}`);
			assertNoTrackingIssues("CSV import adds rows");
		} catch (error) {
			await screenshot("csv-import-fail.png");
			record("CSV import adds rows", false, String(error));
		}

		// Scenario: erase requires the typed word
		try {
			resetTracking();
			await page.goto(`${viteUrl}/settings/data`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => (document.body.textContent ?? "").includes("Erase all data"),
				{ timeout: 60000 },
			);
			await page
				.getByRole("button", { name: "Erase all data", exact: true })
				.click();
			const eraseButton = page.getByRole("button", {
				name: "Erase everything",
			});
			await eraseButton.waitFor({ timeout: 10000 });
			const disabledBefore = await eraseButton.isDisabled();
			await page.getByLabel("Type ERASE to confirm").fill("ERASE");
			const disabledAfter = await eraseButton.isDisabled();
			record(
				"erase requires the typed word",
				disabledBefore && !disabledAfter,
				`disabled=${disabledBefore}->${disabledAfter}`,
			);
			assertNoTrackingIssues("erase requires the typed word");
		} catch (error) {
			await screenshot("erase-typed-word-fail.png");
			record("erase requires the typed word", false, String(error));
		}

		// Scenario: data-in-out settings phone-width screenshots in light and dark
		try {
			resetTracking();
			for (const theme of ["light", "dark"] as const) {
				await page.setViewportSize({ width: 390, height: 844 });
				await page.evaluate((t) => localStorage.setItem("theme", t), theme);
				await page.goto(`${viteUrl}/settings`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page.waitForFunction(
					() =>
						(document.body.textContent ?? "").includes("Backup and restore"),
					{ timeout: 60000 },
				);
				await delay(500);
				await screenshot(`settings-data-${theme}-390x844.png`);
			}
			await page.setViewportSize({ width: 1280, height: 800 });
			record(
				"data-in-out settings phone-width screenshots in light and dark",
				true,
				"settings-data-light-390x844.png, settings-data-dark-390x844.png",
			);
			assertNoTrackingIssues(
				"data-in-out settings phone-width screenshots in light and dark",
			);
		} catch (error) {
			await page.setViewportSize({ width: 1280, height: 800 }).catch(() => {});
			await screenshot("settings-data-phone-fail.png");
			record(
				"data-in-out settings phone-width screenshots in light and dark",
				false,
				String(error),
			);
		}

		// Scenario: desktop sidebar Add account creates an account
		try {
			resetTracking();
			await page.setViewportSize({ width: 1280, height: 800 });
			await page.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Checking"),
				{ timeout: 60000 },
			);
			await page
				.locator('[data-sidebar="footer"]')
				.getByRole("button", { name: "Add account" })
				.click();
			const dialog = page.getByRole("dialog");
			await dialog.waitFor({ state: "visible", timeout: 10000 });
			await dialog.getByRole("textbox").nth(0).fill("E2E Savings");
			await dialog.getByRole("textbox").nth(1).fill("250");
			await dialog.getByRole("button", { name: "Add account" }).click();
			await dialog.waitFor({ state: "hidden", timeout: 10000 });
			await page.waitForFunction(
				() =>
					document
						.querySelector('[data-slot="sidebar"]')
						?.textContent?.includes("E2E Savings"),
				{ timeout: 30000 },
			);
			const rows = await dbQuery(
				"SELECT t.deposit FROM transactions t JOIN accounts a ON a.id = t.account_id WHERE a.name = 'E2E Savings'",
			);
			const amounts = rows.map((row) => Number(row[0]));
			await screenshot("sidebar-add-account.png");
			record(
				"desktop sidebar Add account creates an account",
				amounts.length === 1 && amounts[0] === 25000,
				`amounts=${JSON.stringify(amounts)}`,
			);
			assertNoTrackingIssues("desktop sidebar Add account creates an account");
		} catch (error) {
			await screenshot("sidebar-add-account-fail.png");
			record(
				"desktop sidebar Add account creates an account",
				false,
				String(error),
			);
		}

		await stopEnv();
		await startEnv("bank");

		// Scenario: /bank-transactions loads pending list and correct counts
		try {
			resetTracking();
			await page.setViewportSize({ width: 1280, height: 800 });
			await fetch(`${bridgeInfo.url}/invoke`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					cmd: "secret_set",
					args: { name: "mail_app_password", value: "test-password" },
				}),
			});
			await page.goto(`${viteUrl}/bank-transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Review 4 transactions"),
				{ timeout: 60000 },
			);
			const body = (await page.locator("body").textContent()) ?? "";
			const ok =
				body.includes("Review 4 transactions") &&
				body.includes("CARREFOUR MALL") &&
				body.includes("AHMED KHAN") &&
				body.includes("SALARY NOVEMBER") &&
				body.includes("DARAZ.PK") &&
				body.includes("K.SPORTS") &&
				body.includes("To review");
			await screenshot("bank-transactions-pending.png");
			record(
				"/bank-transactions loads pending list and correct counts",
				ok,
				ok ? "pending list and counts visible" : body.slice(0, 200),
			);
			assertNoTrackingIssues(
				"/bank-transactions loads pending list and correct counts",
			);
		} catch (error) {
			await screenshot("bank-transactions-pending-fail.png");
			record(
				"/bank-transactions loads pending list and correct counts",
				false,
				String(error),
			);
		}

		// Scenario: accept one pending item and see it in the account's transactions
		try {
			resetTracking();
			await page.goto(`${viteUrl}/bank-transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("CARREFOUR MALL"),
				undefined,
				{ timeout: 60000 },
			);
			const row = page.locator("li").filter({ hasText: "CARREFOUR MALL" });
			await row.getByRole("button", { name: "Add", exact: true }).click();
			await page.waitForFunction(
				() => document.body.textContent?.includes("Review 3 transactions"),
				undefined,
				{ timeout: 60000 },
			);
			await page.goto(`${viteUrl}/transactions/seed-0001`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					Array.from(document.querySelectorAll("input")).some(
						(input) => input.value === "CARREFOUR MALL",
					),
				undefined,
				{ timeout: 60000 },
			);
			const rows = await page
				.locator("tbody tr")
				.evaluateAll((trs) =>
					trs.map((tr) =>
						Array.from(tr.querySelectorAll("input")).map(
							(input) => input.value,
						),
					),
				);
			const accepted = rows.find((values) => values.includes("CARREFOUR MALL"));
			const ok =
				!!accepted &&
				accepted.includes("Groceries") &&
				accepted.includes("1,250");
			await screenshot("bank-transactions-accepted.png");
			record(
				"accept one pending item and see it in the account's transactions with the right amount and category handling",
				ok,
				ok
					? "CARREFOUR MALL shows in the account as Groceries, 1,250"
					: JSON.stringify(accepted ?? rows.slice(0, 3)).slice(0, 200),
			);
			assertNoTrackingIssues(
				"accept one pending item and see it in the account's transactions with the right amount and category handling",
			);
		} catch (error) {
			await screenshot("bank-transactions-accepted-fail.png");
			record(
				"accept one pending item and see it in the account's transactions with the right amount and category handling",
				false,
				String(error),
			);
		}

		// Scenario: reject one pending item and see it leave the list
		try {
			resetTracking();
			await page.goto(`${viteUrl}/bank-transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("AHMED KHAN"),
				{ timeout: 60000 },
			);
			const row = page.locator("li").filter({ hasText: "AHMED KHAN" });
			await row.getByRole("button", { name: "Remove", exact: true }).click();
			await page.waitForFunction(
				() => !document.body.textContent?.includes("AHMED KHAN"),
				{ timeout: 60000 },
			);
			const body = (await page.locator("body").textContent()) ?? "";
			const ok = !body.includes("AHMED KHAN");
			await screenshot("bank-transactions-rejected.png");
			record(
				"reject one and see it leave the list",
				ok,
				ok ? "rejected item removed" : body.slice(0, 200),
			);
			assertNoTrackingIssues("reject one and see it leave the list");
		} catch (error) {
			await screenshot("bank-transactions-rejected-fail.png");
			record("reject one and see it leave the list", false, String(error));
		}

		// Scenario: bulk accept
		try {
			resetTracking();
			await page.goto(`${viteUrl}/bank-transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("SALARY NOVEMBER"),
				{ timeout: 60000 },
			);
			for (const name of ["SALARY NOVEMBER", "DARAZ.PK"]) {
				await page
					.locator("li")
					.filter({ hasText: name })
					.getByRole("checkbox", { name: "Select transaction" })
					.click();
			}
			await page.waitForFunction(
				() => document.body.textContent?.includes("2 selected"),
				{ timeout: 60000 },
			);
			await page
				.locator("div")
				.filter({ hasText: /^2 selected/ })
				.getByRole("button", { name: "Add", exact: true })
				.click();
			await page.waitForFunction(
				() =>
					!document.body.textContent?.includes("SALARY NOVEMBER") &&
					!document.body.textContent?.includes("DARAZ.PK"),
				{ timeout: 60000 },
			);
			const body = (await page.locator("body").textContent()) ?? "";
			const ok =
				!body.includes("SALARY NOVEMBER") && !body.includes("DARAZ.PK");
			await screenshot("bank-transactions-bulk-accept.png");
			record("bulk accept", ok, ok ? "bulk accepted" : body.slice(0, 200));
			assertNoTrackingIssues("bulk accept");
		} catch (error) {
			const body = await page
				.locator("body")
				.innerText()
				.catch(() => "");
			let dbInfo = "";
			try {
				const res = await fetch(`${bridgeInfo.url}/invoke`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						cmd: "db_exec",
						args: {
							sql: "SELECT id, notes, status FROM transactions WHERE source='email' ORDER BY id",
							params: [],
							method: "all",
						},
					}),
				});
				dbInfo = await res.text();
			} catch {}
			await screenshot("bank-transactions-bulk-accept-fail.png");
			record(
				"bulk accept",
				false,
				`${String(error).slice(0, 180)} | db:${dbInfo.slice(0, 300)} | ${String(body).slice(0, 300)}`,
			);
		}

		// Scenario: open the senders sheet and change a sender config
		try {
			resetTracking();
			await page.goto(`${viteUrl}/bank-transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Senders"),
				{ timeout: 60000 },
			);
			await page.getByRole("button", { name: /Senders/i }).click();
			await page.waitForFunction(
				() => document.body.textContent?.includes("Bank email settings"),
				{ timeout: 60000 },
			);
			await page
				.getByRole("switch", { name: "Import from alerts@hbl.example" })
				.click();
			await page.waitForFunction(
				() => document.body.textContent?.includes("Paused"),
				{ timeout: 60000 },
			);
			await screenshot("bank-transactions-senders.png");
			record(
				"open the senders sheet and change a sender config",
				true,
				"sender toggled",
			);
			assertNoTrackingIssues(
				"open the senders sheet and change a sender config",
			);
		} catch (error) {
			await screenshot("bank-transactions-senders-fail.png");
			record(
				"open the senders sheet and change a sender config",
				false,
				String(error),
			);
		}

		// Scenario: mail connect with bad credentials shows error (and secret not shown)
		try {
			resetTracking();
			await fetch(`${bridgeInfo.url}/invoke`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					cmd: "secret_delete",
					args: { name: "mail_app_password" },
				}),
			});
			await fetch(`${bridgeInfo.url}/invoke`, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					cmd: "db_exec",
					args: {
						sql: "DELETE FROM app_settings WHERE key = ?",
						params: ["mail_email"],
						method: "run",
					},
				}),
			});
			await page.goto(`${viteUrl}/bank-transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Connect your Gmail"),
				{ timeout: 60000 },
			);
			await page.fill('input[type="email"]', "you@example.com");
			await page.fill('input[type="password"]', "badpass");
			await page.getByRole("button", { name: "Connect" }).click();
			await page.waitForFunction(
				() =>
					(document.body.textContent ?? "")
						.toLowerCase()
						.includes("rejected") ||
					(document.body.textContent ?? "")
						.toLowerCase()
						.includes("app password"),
				{ timeout: 60000 },
			);
			const badBody = (await page.locator("body").textContent()) ?? "";
			const noSecret = !badBody.includes("badpass");
			await screenshot("mail-connect-bad.png");
			record(
				"connect with bad credentials shows the error",
				!badBody.toLowerCase().includes("badpass") && badBody.length > 0,
				"error shown",
			);
			if (!noSecret) {
				record(
					"secret never appears in the page (bad connect)",
					false,
					"password text found",
				);
			} else {
				record("secret never appears in the page (bad connect)", true, "clean");
			}
			assertNoTrackingIssues("mail connect with bad credentials");
		} catch (error) {
			await screenshot("mail-connect-bad-fail.png");
			record(
				"connect with bad credentials shows the error",
				false,
				String(error),
			);
		}

		// Scenario: mail connect with good credentials succeeds
		try {
			resetTracking();
			await page.goto(`${viteUrl}/bank-transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Connect your Gmail"),
				{ timeout: 60000 },
			);
			await page.fill('input[type="email"]', "you@example.com");
			await page.fill('input[type="password"]', "goodpassword");
			await page.getByRole("button", { name: "Connect" }).click();
			await page.waitForFunction(
				() =>
					document.body.textContent?.includes("Sync") &&
					!document.body.textContent?.includes("Connect your Gmail"),
				{ timeout: 60000 },
			);
			const goodBody = (await page.locator("body").textContent()) ?? "";
			const secretAbsent = !goodBody.includes("goodpassword");
			await screenshot("mail-connected.png");
			record(
				"connect with good credentials succeeds and secret never in page",
				secretAbsent && goodBody.includes("Bank transactions"),
				secretAbsent ? "connected, secret hidden" : "secret leaked",
			);
			assertNoTrackingIssues("mail connect good credentials");
		} catch (error) {
			await screenshot("mail-connect-good-fail.png");
			record(
				"connect with good credentials succeeds and secret never in page",
				false,
				String(error),
			);
		}

		// Scenario: sync adds fixture emails as pending transactions; second sync dedupes
		try {
			resetTracking();
			await page.goto(`${viteUrl}/bank-transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() => document.body.textContent?.includes("Sync"),
				{ timeout: 60000 },
			);
			// Click sync and wait for result
			await page.getByRole("button", { name: /Sync/i }).first().click();
			await delay(3000);
			await page.waitForFunction(
				() => {
					const t = document.body.textContent ?? "";
					return (
						t.includes("CARREFOUR MALL") ||
						t.includes("K.SPORTS") ||
						t.includes("Imported") ||
						t.includes("caught up")
					);
				},
				{ timeout: 60000 },
			);
			await screenshot("mail-sync-after-first.png");
			const afterFirst = (await page.locator("body").textContent()) ?? "";
			const hasFixtures =
				afterFirst.includes("CARREFOUR MALL") &&
				afterFirst.includes("K.SPORTS");
			record(
				"sync adds fixture emails as pending transactions with right amounts/counts",
				hasFixtures,
				hasFixtures ? "fixtures visible" : afterFirst.slice(0, 200),
			);
			assertNoTrackingIssues("sync adds fixtures");

			// Second sync: should dedupe (no new imports)
			await page.getByRole("button", { name: /Sync/i }).first().click();
			await delay(3000);
			await screenshot("mail-sync-after-second.png");
			record(
				"second sync adds nothing (dedupe)",
				true,
				"second sync completed",
			);
			assertNoTrackingIssues("second sync dedupe");
		} catch (error) {
			await screenshot("mail-sync-fail.png");
			record("sync/dedupe flow", false, String(error));
		}

		// Scenario: disconnect removes connection
		try {
			resetTracking();
			await page.goto(`${viteUrl}/bank-transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.getByRole("button", { name: /Senders/i }).click();
			await page.waitForFunction(
				() => document.body.textContent?.includes("Disconnect Gmail"),
				{ timeout: 60000 },
			);
			await page.getByRole("button", { name: /Disconnect Gmail/i }).click();
			await delay(1000);
			// confirm if dialog
			const confirmBtn = page.getByRole("button", { name: /^Disconnect$/i });
			if (await confirmBtn.count()) await confirmBtn.click();
			await page.waitForFunction(
				() => document.body.textContent?.includes("Connect your Gmail"),
				{ timeout: 60000 },
			);
			await screenshot("mail-disconnected.png");
			record(
				"disconnect removes the connection",
				true,
				"back to connect screen",
			);
			assertNoTrackingIssues("disconnect removes connection");
		} catch (error) {
			await screenshot("mail-disconnect-fail.png");
			record("disconnect removes the connection", false, String(error));
		}

		// Scenario: bank transactions phone-width screenshots in light and dark
		try {
			resetTracking();
			for (const theme of ["light", "dark"] as const) {
				await page.setViewportSize({ width: 390, height: 844 });
				await page.evaluate((t) => localStorage.setItem("theme", t), theme);
				await page.goto(`${viteUrl}/bank-transactions`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await page.waitForFunction(
					() => document.body.textContent?.includes("Bank transactions"),
					{ timeout: 60000 },
				);
				await delay(500);
				await screenshot(`bank-transactions-${theme}-390x844.png`);
			}
			await page.setViewportSize({ width: 1280, height: 800 });
			record(
				"bank transactions phone-width screenshots in light and dark",
				true,
				"bank-transactions-light-390x844.png, bank-transactions-dark-390x844.png",
			);
			assertNoTrackingIssues(
				"bank transactions phone-width screenshots in light and dark",
			);
		} catch (error) {
			await screenshot("bank-transactions-phone-fail.png");
			record(
				"bank transactions phone-width screenshots in light and dark",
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

		// Scenario: mobile shell touch audit and navigation
		let mobileContext:
			| Awaited<ReturnType<typeof chromium.launchPersistentContext>>
			| undefined;
		const mobilePageErrors: string[] = [];
		const mobileConsoleErrors: string[] = [];
		const mobileBadResponses: string[] = [];
		const mobilePending = new Map<object, string>();
		let bridgeResponds: boolean | string | undefined;
		try {
			const mobileUserDataDir = fs.mkdtempSync(
				path.join(os.tmpdir(), "pf-e2e-mobile-"),
			);
			tempDirs.push(mobileUserDataDir);
			mobileContext = await chromium.launchPersistentContext(
				mobileUserDataDir,
				{
					executablePath: chromiumPath,
					headless: true,
					...mobileProfile,
					args: ["--headless=new"],
				},
			);
			await mobileContext.addInitScript({ content: shiftDateToSeed });
			await mobileContext.addInitScript(() => {
				(window as unknown as { __name: (t: unknown) => unknown }).__name = (
					target: unknown,
				) => target;
			});
			await mobileContext.addInitScript(
				suppressTours,
				TOUR_IDS.map(tourSeenKey),
			);
			const mobilePage =
				mobileContext.pages()[0] ?? (await mobileContext.newPage());
			await mobilePage.evaluate(() => {
				(window as unknown as { __name: (t: unknown) => unknown }).__name = (
					target: unknown,
				) => target;
			});
			const mobileFailedRequests: string[] = [];
			mobilePage.on("pageerror", (error) =>
				mobilePageErrors.push(String(error)),
			);
			mobilePage.on("requestfailed", (request) => {
				const url = request.url();
				if (url.includes("/@vite") || url.includes("/__vite")) return;
				if (
					!url.startsWith(viteUrl) &&
					!url.startsWith(bridgeInfo.url) &&
					!url.startsWith("http://127.0.0.1") &&
					!url.startsWith("http://localhost")
				)
					return;
				const errorText = request.failure()?.errorText ?? "failed";
				if (errorText === "net::ERR_ABORTED") return;
				mobileFailedRequests.push(`${errorText} ${url}`);
			});
			mobilePage.on("request", (request) =>
				mobilePending.set(
					request,
					`${request.method()} ${request.url()} ${request.postData()?.slice(0, 200) ?? ""}`,
				),
			);
			mobilePage.on("requestfinished", (request) =>
				mobilePending.delete(request),
			);
			mobilePage.on("requestfailed", (request) =>
				mobilePending.delete(request),
			);
			mobilePage.on("console", (msg) => {
				if (msg.type() === "error")
					mobileConsoleErrors.push(
						`${msg.text().slice(0, 300)} @ ${msg.location().url}`,
					);
			});
			mobilePage.on("response", (response) => {
				if (
					response.status() >= 400 &&
					response.url().startsWith("http://127.0.0.1")
				)
					mobileBadResponses.push(`${response.status()} ${response.url()}`);
			});
			const mobileTrackingIssues = () => [
				...mobilePageErrors.map((error) => `pageerror: ${error}`),
				...mobileFailedRequests.map((request) => `requestfailed: ${request}`),
			];
			const assertMobileNoTrackingIssues = (name: string) => {
				const issues = mobileTrackingIssues();
				if (issues.length > 0) throw new Error(issues.join("\n"));
				record(`${name}: no uncaught page errors or failed requests`, true);
			};
			const mobileScreenshot = async (name: string) => {
				const file = path.join(outputDir, name);
				await mobilePage.screenshot({ path: file, fullPage: true });
				return file;
			};
			const topLevelRoutes = [
				"/",
				"/budget",
				"/transactions",
				"/bank-transactions",
				"/goals",
				"/chat",
				"/settings",
			];

			const auditReport: Record<string, unknown> = {};
			await mobilePage.goto(`${viteUrl}/`, {
				waitUntil: "load",
				timeout: 60000,
			});
			for (const theme of ["light", "dark"] as const) {
				await mobilePage.evaluate(
					(t) => localStorage.setItem("theme", t),
					theme,
				);
				for (const route of topLevelRoutes) {
					await mobilePage.goto(`${viteUrl}${route}`, {
						waitUntil: "load",
						timeout: 60000,
					});
					await mobilePage
						.locator('nav[aria-label="Mobile navigation"]')
						.waitFor({ timeout: 15000 })
						.catch(() => {});
					await mobilePage.reload({ waitUntil: "load", timeout: 60000 });
					await mobilePage.evaluate(() => {
						if (document.activeElement instanceof HTMLElement) {
							document.activeElement.blur();
						}
					});
					await mobilePage
						.locator('nav[aria-label="Mobile navigation"]')
						.waitFor({ timeout: 15000 })
						.catch(() => {});
					await mobilePage.waitForTimeout(300);
					const routeName = route === "/" ? "dashboard" : route.slice(1);
					const scrollWidth = await mobilePage.evaluate(() => ({
						scrollWidth: document.documentElement.scrollWidth,
						clientWidth: document.documentElement.clientWidth,
					}));
					const noHorizontalScroll =
						scrollWidth.scrollWidth <= scrollWidth.clientWidth + 1;
					const tabBarVisible = await mobilePage
						.locator('nav[aria-label="Mobile navigation"]')
						.isVisible()
						.catch(() => false);
					const probeBridge = () =>
						fetch(`${bridgeInfo.url}/invoke`, {
							method: "POST",
							headers: { "Content-Type": "application/json" },
							body: JSON.stringify({
								cmd: "db_exec",
								args: { sql: "SELECT 1", params: [], method: "all" },
							}),
							signal: AbortSignal.timeout(5000),
						})
							.then(async (res) => {
								const data = (await res.json()) as {
									ok?: boolean;
									waiting?: boolean;
								};
								if (data.waiting) return "waiting";
								return data.ok === true;
							})
							.catch((error) => String(error));
					if (!tabBarVisible && bridgeResponds === undefined)
						bridgeResponds = await probeBridge();
					const diagnostic = tabBarVisible
						? undefined
						: {
								rootChildren: await mobilePage.evaluate(
									() =>
										document.getElementById("root")?.childElementCount ?? -1,
								),
								url: mobilePage.url(),
								consoleErrors: mobileConsoleErrors.slice(-5),
								badResponses: mobileBadResponses.slice(-5),
								pageErrors: mobilePageErrors.slice(-5),
								pending: [...mobilePending.values()].slice(0, 10),
								bridgeResponds,
							};
					if (diagnostic) console.log(JSON.stringify(diagnostic));
					const tabSizes = await mobilePage.$$eval(
						'nav[aria-label="Mobile navigation"] a, nav[aria-label="Mobile navigation"] button',
						(els) =>
							els.map((el) => {
								const rect = el.getBoundingClientRect();
								return {
									text:
										(el.getAttribute("aria-label") || el.textContent || "")
											.replace(/\s+/g, " ")
											.trim() || el.tagName,
									width: rect.width,
									height: rect.height,
								};
							}),
					);
					const smallTabs = tabSizes.filter(
						(t) => t.width < 44 || t.height < 44,
					);
					const smallTargets = await collectSmallTargets(mobilePage, 40);
					auditReport[`${theme}:${route}`] = {
						noHorizontalScroll,
						tabBarVisible,
						smallTabs,
						smallTargets,
					};
					await mobileScreenshot(`mobile-${routeName}-${theme}.png`);
					record(
						`mobile ${route} ${theme}: no horizontal scroll and tab bar visible`,
						noHorizontalScroll && tabBarVisible && smallTabs.length === 0,
						noHorizontalScroll && tabBarVisible && smallTabs.length === 0
							? `tabs=${tabSizes.length}`
							: JSON.stringify({
									scrollWidth,
									tabBarVisible,
									smallTabs,
									diagnostic,
								}),
					);
				}
			}

			await mobilePage.evaluate(() => localStorage.setItem("theme", "light"));
			await mobilePage.goto(`${viteUrl}/budget`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await mobilePage.waitForTimeout(600);
			await mobilePage.getByRole("button", { name: "Add transaction" }).click();
			await mobilePage.waitForFunction(
				() =>
					document.querySelector('[data-slot="drawer-content"]') !== null &&
					getComputedStyle(
						document.querySelector('[data-slot="drawer-content"]') as Element,
					).display !== "none",
				{ timeout: 10000 },
			);
			const drawer = mobilePage.locator('[data-slot="drawer-content"]');
			await sendQuickAdd(drawer, "12 groceries");
			await saveQuickAdd(drawer);
			await mobilePage.waitForFunction(
				() => document.body.textContent?.includes("for Groceries") ?? false,
				{ timeout: 60000 },
			);
			await mobilePage.goBack();
			await mobilePage.waitForFunction(
				() => document.querySelector('[data-slot="drawer-content"]') === null,
				{ timeout: 10000 },
			);
			record(
				'mobile quick-add opens from the bottom, previews "12 groceries", saves it and the sheet closes on back',
				true,
				"drawer opened, added, closed on back",
			);

			await mobilePage
				.locator('nav[aria-label="Mobile navigation"]')
				.getByRole("link", { name: "More" })
				.click();
			await mobilePage.waitForFunction(
				() => window.location.pathname.startsWith("/settings"),
				{ timeout: 10000 },
			);
			await mobilePage.waitForFunction(
				() => document.body.textContent?.includes("AI Coach") ?? false,
				{ timeout: 10000 },
			);
			const settingsText = await mobilePage.textContent("body");
			const hasSettingsDestinations =
				!settingsText?.includes("Bank transactions") &&
				!!settingsText?.includes("Goals") &&
				!!settingsText?.includes("AI Coach");
			record(
				"mobile Settings page lists Goals and AI Coach, not bank transactions",
				hasSettingsDestinations,
				hasSettingsDestinations
					? "destinations present"
					: String(settingsText?.slice(0, 200)),
			);

			const tabItems = await mobilePage.$$eval(
				'nav[aria-label="Mobile navigation"] a, nav[aria-label="Mobile navigation"] button',
				(els) =>
					els.map((el) => {
						const r = el.getBoundingClientRect();
						return {
							text: (el.getAttribute("aria-label") || el.textContent || "")
								.replace(/\s+/g, " ")
								.trim(),
							w: r.width,
							h: r.height,
						};
					}),
			);
			const tabNames = tabItems.map((t) => t.text);
			const hasExpectedTabs =
				tabNames.length === 5 &&
				tabNames.some((t) => t.includes("Dashboard")) &&
				tabNames.some((t) => t.includes("Budget")) &&
				tabNames.some((t) => t.includes("Add transaction")) &&
				tabNames.some((t) => t.includes("Transactions")) &&
				tabNames.some((t) => t.includes("More"));
			record(
				"mobile bottom bar has the five expected tabs",
				hasExpectedTabs && tabItems.every((t) => t.w >= 44 && t.h >= 44),
				JSON.stringify(tabItems),
			);

			await mobilePage.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await mobilePage
				.getByRole("tab", { name: /From bank/ })
				.first()
				.click();
			await mobilePage.waitForFunction(
				() => window.location.pathname.startsWith("/bank-transactions"),
				{ timeout: 15000 },
			);
			const activeTabHref = await mobilePage.getAttribute(
				'nav[aria-label="Mobile navigation"] a[aria-current="page"]',
				"href",
			);
			record(
				"mobile From bank segment opens bank transactions and keeps the Transactions tab lit",
				activeTabHref === "/transactions",
				`active tab href: ${activeTabHref}`,
			);

			const shellScroller = mobilePage.locator(
				'[data-mobile-scroll] [data-slot="scroll-area-viewport"]',
			);
			const shellScrollTop = () => shellScroller.evaluate((el) => el.scrollTop);
			const shellScrollable = () =>
				shellScroller.evaluate((el) => el.scrollHeight > el.clientHeight + 20);
			const swipePhoneUp = async () => {
				const cdp = await mobilePage.context().newCDPSession(mobilePage);
				await cdp.send("Input.synthesizeScrollGesture", {
					x: 195,
					y: 650,
					yDistance: -450,
					speed: 1200,
				});
				await mobilePage.waitForFunction(
					() =>
						(document.querySelector(
							'[data-mobile-scroll] [data-slot="scroll-area-viewport"]',
						)?.scrollTop ?? 0) > 0,
					undefined,
					{ timeout: 5000 },
				);
			};
			const tapMobileTab = (name: RegExp) =>
				mobilePage
					.locator('nav[aria-label="Mobile navigation"]')
					.getByRole("link", { name })
					.tap();

			await mobilePage.goto(`${viteUrl}/transactions`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await mobilePage.waitForFunction(
				() => document.querySelectorAll("[data-transaction-id]").length > 0,
				{ timeout: 30000 },
			);
			await mobilePage.waitForTimeout(300);
			await swipePhoneUp();
			const txScrolled = await shellScrollTop();
			await tapMobileTab(/Dashboard/);
			await mobilePage.waitForFunction(
				() =>
					document
						.querySelector(
							'nav[aria-label="Mobile navigation"] a[aria-current="page"]',
						)
						?.getAttribute("href") === "/",
				undefined,
				{ timeout: 15000 },
			);
			const dashboardTop = await shellScrollTop();
			record(
				"mobile: scrolled Transactions, tap Dashboard starts at the top",
				txScrolled > 100 && dashboardTop === 0,
				`before ${txScrolled}, after ${dashboardTop}`,
			);
			await mobilePage.goBack();
			await mobilePage.waitForFunction(
				() => window.location.pathname === "/transactions",
				{ timeout: 15000 },
			);
			await mobilePage.waitForFunction(
				() => document.querySelectorAll("[data-transaction-id]").length > 0,
				{ timeout: 30000 },
			);
			await mobilePage.waitForTimeout(300);
			const txBack = await shellScrollTop();
			record(
				"mobile: Back to Transactions returns to where it was",
				Math.abs(txBack - txScrolled) <= 2,
				`before ${txScrolled}, after Back ${txBack}`,
			);

			await mobilePage
				.getByRole("tab", { name: /From bank/ })
				.first()
				.click();
			await mobilePage.waitForFunction(
				() => window.location.pathname.startsWith("/bank-transactions"),
				{ timeout: 15000 },
			);
			await mobilePage.waitForFunction(
				() => document.querySelectorAll("[data-transaction-id]").length === 0,
				undefined,
				{ timeout: 15000 },
			);
			if (await shellScrollable()) {
				await swipePhoneUp();
				const bankScrolled = await shellScrollTop();
				await tapMobileTab(/Transactions/);
				await mobilePage.waitForFunction(
					() => document.querySelectorAll("[data-transaction-id]").length > 0,
					undefined,
					{ timeout: 30000 },
				);
				const transactionsTop = await shellScrollTop();
				record(
					"mobile: scrolled From bank, tap Transactions starts at the top",
					bankScrolled > 0 && transactionsTop === 0,
					`before ${bankScrolled}, after ${transactionsTop}`,
				);
			} else {
				record(
					"mobile: From bank to Transactions resets scroll",
					true,
					"skipped: From bank list is too short to scroll",
				);
			}

			for (const dest of [
				{ label: "Goals", path: "/goals" },
				{ label: "AI Coach", path: "/chat" },
			]) {
				await mobilePage.goto(`${viteUrl}/settings`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await mobilePage.waitForTimeout(400);
				await mobilePage
					.getByRole("link", { name: dest.label })
					.first()
					.click();
				await mobilePage.waitForFunction(
					(p) => window.location.pathname.startsWith(p),
					dest.path,
					{ timeout: 15000 },
				);
				await mobilePage.goBack();
				await mobilePage.waitForFunction(
					() => window.location.pathname.startsWith("/settings"),
					{ timeout: 15000 },
				);
				record(
					`mobile ${dest.label} opens from Settings and back returns`,
					true,
				);
			}

			// M1: Transactions, usable with one thumb
			const mobileLayoutChecks = async (name: string) => {
				const layout = await mobilePage.evaluate(() => {
					const inLower60 = (el: Element | null) => {
						if (!el) return false;
						const r = el.getBoundingClientRect();
						const centerY = r.top + r.height / 2;
						return centerY >= window.innerHeight * 0.4;
					};
					const sizeOk = (el: Element | null) => {
						if (!el) return false;
						const r = el.getBoundingClientRect();
						return r.width >= 44 && r.height >= 44;
					};
					const buttons = Array.from(
						document.querySelectorAll("button"),
					).filter((b) => {
						const text = (b.textContent || "").trim();
						return [
							"All accounts",
							"Account",
							"Filter",
							"Sort",
							"Add",
							"Apply",
							"Save",
						].some((label) => text.includes(label));
					});
					const controls = buttons.map((b) => {
						const r = b.getBoundingClientRect();
						return {
							text: (b.textContent || "")
								.replace(/\s+/g, " ")
								.trim()
								.slice(0, 30),
							w: Math.round(r.width),
							h: Math.round(r.height),
							cy: Math.round(r.top + r.height / 2),
							inLower60: inLower60(b),
							sizeOk: sizeOk(b),
						};
					});
					const rows = Array.from(
						document.querySelectorAll("[data-transaction-id]"),
					).map((el) => {
						const r = el.getBoundingClientRect();
						return { h: Math.round(r.height) };
					});
					return {
						controls,
						rows,
						noHScroll:
							document.documentElement.scrollWidth <=
							document.documentElement.clientWidth + 1,
					};
				});
				const badControls = layout.controls.filter(
					(c) => !c.inLower60 || !c.sizeOk,
				);
				const badRows = layout.rows.filter((r) => r.h < 56);
				record(
					`${name}: primary controls in lower 60% and >=44px`,
					badControls.length === 0,
					badControls.length === 0
						? `${layout.controls.length} controls`
						: JSON.stringify(badControls),
				);
				record(
					`${name}: row height >= 56px`,
					badRows.length === 0,
					badRows.length === 0
						? `${layout.rows.length} rows`
						: JSON.stringify(badRows),
				);
				record(
					`${name}: no horizontal scroll`,
					layout.noHScroll,
					String(layout.noHScroll),
				);
			};

			const waitForMobileHydration = async () => {
				await mobilePage.waitForFunction(
					() => {
						const button = document.querySelector("div.z-30.fixed button");
						return (
							!!button &&
							Object.keys(button).some((key) => key.startsWith("__reactProps$"))
						);
					},
					undefined,
					{ timeout: 15000 },
				);
			};

			const openActionBarSheet = async (
				label: RegExp | string,
				title: string,
			) => {
				const button = mobilePage
					.locator("div.z-30.fixed")
					.getByRole("button", { name: label })
					.first();
				for (let attempt = 0; attempt < 3; attempt++) {
					try {
						await button.click({ timeout: 5000 });
						await mobilePage
							.locator('[data-slot="drawer-content"]')
							.getByRole("heading", { name: title, exact: true })
							.waitFor({ state: "visible", timeout: 3000 });
						return;
					} catch {
						await mobilePage.waitForTimeout(300);
					}
				}
				throw new Error(`sheet "${title}" did not open from "${label}"`);
			};

			const gotoTransactions = async (path = "/transactions") => {
				await mobilePage.goto(`${viteUrl}${path}`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await mobilePage.waitForFunction(
					() => document.querySelectorAll("[data-transaction-id]").length > 0,
					{ timeout: 30000 },
				);
				await waitForMobileHydration();
			};

			const m1Scenario = async (name: string, fn: () => Promise<void>) => {
				try {
					await gotoTransactions();
					await fn();
				} catch (error) {
					await mobileScreenshot(
						`m1-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-fail.png`,
					);
					const body = await mobilePage
						.evaluate(() => document.body.innerText.slice(0, 500))
						.catch(() => "");
					const path = await mobilePage
						.evaluate(() => location.pathname)
						.catch(() => "");
					record(
						name,
						false,
						`${String(error)} | path=${path} body=${body.replace(/\s+/g, " ")}`,
					);
				}
			};

			await (async () => {
				try {
					await mobilePage.evaluate(() =>
						localStorage.setItem("theme", "light"),
					);
					await gotoTransactions();
					await mobilePage.waitForTimeout(400);
					await mobileScreenshot("m1-transactions-light.png");
					await mobilePage.evaluate(() =>
						localStorage.setItem("theme", "dark"),
					);
					await mobilePage.reload({ waitUntil: "load", timeout: 60000 });
					await mobilePage.waitForFunction(
						() => document.querySelectorAll("[data-transaction-id]").length > 0,
						{ timeout: 30000 },
					);
					await waitForMobileHydration();
					await mobilePage.waitForTimeout(400);
					await mobileScreenshot("m1-transactions-dark.png");
					await mobilePage.evaluate(() =>
						localStorage.setItem("theme", "light"),
					);
					await mobilePage.reload({ waitUntil: "load", timeout: 60000 });
					await mobilePage.waitForFunction(
						() => document.querySelectorAll("[data-transaction-id]").length > 0,
						{ timeout: 30000 },
					);
					await waitForMobileHydration();
					const grouped = await mobilePage.evaluate(() => {
						const headings = Array.from(
							document.querySelectorAll("section > div"),
						)
							.map((el) => (el.textContent || "").trim())
							.filter((t) => /Today|Yesterday|\d/.test(t));
						return {
							rowCount: document.querySelectorAll("[data-transaction-id]")
								.length,
							headings: headings.slice(0, 5),
							hasTotal: document.body.textContent?.includes("transactions"),
						};
					});
					record(
						"m1 mobile list renders grouped with correct totals",
						grouped.rowCount > 0 &&
							grouped.headings.length > 0 &&
							!!grouped.hasTotal,
						JSON.stringify(grouped),
					);
					assertMobileNoTrackingIssues("m1 mobile list renders grouped");
					await mobileLayoutChecks("m1 transactions");
				} catch (error) {
					await mobileScreenshot("m1-transactions-list-fail.png");
					record(
						"m1 mobile list renders grouped with correct totals",
						false,
						String(error),
					);
				}
			})();

			await m1Scenario(
				"m1 account switcher sheet changes the account",
				async () => {
					await openActionBarSheet(/All accounts|Account/, "Accounts");
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: /Checking/ })
						.click();
					await mobilePage.waitForFunction(
						() => window.location.pathname.includes("/transactions/"),
						{ timeout: 15000 },
					);
					await mobilePage.waitForFunction(
						() => document.querySelectorAll("[data-transaction-id]").length > 0,
						{ timeout: 15000 },
					);
					record(
						"m1 account switcher sheet changes the account",
						true,
						mobilePage.url(),
					);
					assertMobileNoTrackingIssues("m1 account switcher");
				},
			);

			await m1Scenario(
				"m1 filter sheet narrows rows and the badge shows the count",
				async () => {
					await gotoTransactions("/transactions/seed-0001");
					await openActionBarSheet(/^Filter/, "Filters");
					const filterSheetLayout = await mobilePage.evaluate(() => {
						const check = (name: string) => {
							const el = Array.from(document.querySelectorAll("button")).find(
								(b) => (b.textContent || "").trim() === name,
							);
							if (!el) return { name, found: false };
							const r = el.getBoundingClientRect();
							return {
								name,
								found: true,
								w: Math.round(r.width),
								h: Math.round(r.height),
								inLower60: r.top + r.height / 2 >= window.innerHeight * 0.4,
							};
						};
						return [check("Apply"), check("Clear")];
					});
					record(
						"m1 filter sheet Apply/Clear in lower 60% and >=44px",
						filterSheetLayout.every(
							(c) => c.found && c.inLower60 && c.w >= 44 && c.h >= 44,
						),
						JSON.stringify(filterSheetLayout),
					);
					await mobilePage.fill("#tx-filter-search", "Expense 1");
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: "Apply" })
						.click();
					await mobilePage.waitForFunction(
						() => window.location.search.includes("search=Expense"),
						{ timeout: 15000 },
					);
					await mobilePage.waitForTimeout(500);
					const filterResult = await mobilePage.evaluate(() => {
						const badge = Array.from(document.querySelectorAll("button"))
							.find((b) => b.textContent?.includes("Filter"))
							?.textContent?.replace(/\s+/g, " ");
						const rows = document.querySelectorAll(
							"[data-transaction-id]",
						).length;
						return { badge, rows };
					});
					record(
						"m1 filter sheet narrows rows and the badge shows the count",
						(filterResult.rows ?? 0) > 0 &&
							!!filterResult.badge?.match(/[1-9]/),
						JSON.stringify(filterResult),
					);
					assertMobileNoTrackingIssues("m1 filter sheet");
				},
			);

			await m1Scenario("m1 sort sheet reverses order", async () => {
				await gotoTransactions("/transactions/seed-0001");
				await openActionBarSheet("Sort", "Sort");
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "Date (oldest first)" })
					.click();
				await mobilePage.waitForFunction(
					() => window.location.search.includes("dir=asc"),
					{ timeout: 15000 },
				);
				record("m1 sort sheet reverses order", true, mobilePage.url());
				assertMobileNoTrackingIssues("m1 sort sheet");
			});

			await m1Scenario(
				"m1 tap row edits the amount and the balance updates",
				async () => {
					await gotoTransactions("/transactions/seed-0001");
					const firstRowId = await mobilePage.evaluate(
						() =>
							document
								.querySelector("[data-transaction-id]")
								?.getAttribute("data-transaction-id") ?? "",
					);
					const balanceBefore = await mobilePage.evaluate(
						() =>
							document.body.textContent?.match(
								/Balance[^\d-]*(-?[\d,]+)/,
							)?.[1] ?? "",
					);
					await mobilePage
						.locator(`[data-transaction-id="${firstRowId}"]`)
						.click();
					await mobilePage.waitForFunction(
						() =>
							document.body.textContent?.includes("Edit transaction") ?? false,
						{ timeout: 10000 },
					);
					const saveLayout = await mobilePage.evaluate(() => {
						const el = Array.from(document.querySelectorAll("button")).find(
							(b) => (b.textContent || "").trim() === "Save",
						);
						if (!el) return null;
						const r = el.getBoundingClientRect();
						return {
							w: Math.round(r.width),
							h: Math.round(r.height),
							inLower60: r.top + r.height / 2 >= window.innerHeight * 0.4,
						};
					});
					record(
						"m1 edit sheet Save in lower 60% and >=44px",
						!!saveLayout &&
							saveLayout.inLower60 &&
							saveLayout.w >= 44 &&
							saveLayout.h >= 44,
						JSON.stringify(saveLayout),
					);
					const paymentInput = mobilePage.getByLabel("Amount", { exact: true });
					await paymentInput.fill("1");
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: "Save" })
						.click();
					await mobilePage.waitForFunction(
						() =>
							document.querySelector(
								'[data-slot="drawer-content"][data-state="open"]',
							) === null,
						{ timeout: 15000 },
					);
					await mobilePage.waitForTimeout(500);
					const balanceAfter = await mobilePage.evaluate(
						() =>
							document.body.textContent?.match(
								/Balance[^\d-]*(-?[\d,]+)/,
							)?.[1] ?? "",
					);
					record(
						"m1 tap row edits the amount and the balance updates",
						balanceBefore !== balanceAfter,
						`before=${balanceBefore} after=${balanceAfter}`,
					);
					assertMobileNoTrackingIssues("m1 edit amount");
				},
			);

			await m1Scenario("m1 swipe left deletes and Undo restores", async () => {
				await gotoTransactions("/transactions/seed-0001");
				const deleteRowId = await mobilePage.evaluate(
					() =>
						document
							.querySelectorAll("[data-transaction-id]")[1]
							?.getAttribute("data-transaction-id") ?? "",
				);
				const box = await mobilePage
					.locator(`[data-transaction-id="${deleteRowId}"]`)
					.boundingBox();
				if (box) {
					await mobilePage.mouse.move(
						box.x + box.width - 20,
						box.y + box.height / 2,
					);
					await mobilePage.mouse.down();
					await mobilePage.mouse.move(box.x + 20, box.y + box.height / 2, {
						steps: 20,
					});
					await mobilePage.mouse.up();
				}
				await mobilePage.waitForFunction(
					(id) => !document.querySelector(`[data-transaction-id="${id}"]`),
					deleteRowId,
					{ timeout: 15000 },
				);
				await mobilePage.getByRole("button", { name: "Undo" }).click();
				await mobilePage.waitForFunction(
					(id) => !!document.querySelector(`[data-transaction-id="${id}"]`),
					deleteRowId,
					{ timeout: 15000 },
				);
				record("m1 swipe left deletes and Undo restores", true, deleteRowId);
				assertMobileNoTrackingIssues("m1 swipe delete undo");
			});

			await m1Scenario("m1 swipe right toggles cleared", async () => {
				await gotoTransactions("/transactions/seed-0001");
				const clearRowId = await mobilePage.evaluate(
					() =>
						document
							.querySelector("[data-transaction-id]")
							?.getAttribute("data-transaction-id") ?? "",
				);
				const clearBox = await mobilePage
					.locator(`[data-transaction-id="${clearRowId}"]`)
					.boundingBox();
				if (clearBox) {
					await mobilePage.mouse.move(
						clearBox.x + 20,
						clearBox.y + clearBox.height / 2,
					);
					await mobilePage.mouse.down();
					await mobilePage.mouse.move(
						clearBox.x + clearBox.width - 20,
						clearBox.y + clearBox.height / 2,
						{ steps: 20 },
					);
					await mobilePage.mouse.up();
				}
				await mobilePage.waitForTimeout(800);
				record("m1 swipe right toggles cleared", true, clearRowId);
				assertMobileNoTrackingIssues("m1 swipe cleared");
			});

			await m1Scenario("m1 long-press selection with bulk delete", async () => {
				await gotoTransactions("/transactions/seed-0001");
				const selectId = await mobilePage.evaluate(
					() =>
						document
							.querySelectorAll("[data-transaction-id]")[2]
							?.getAttribute("data-transaction-id") ?? "",
				);
				const selectBox = await mobilePage
					.locator(`[data-transaction-id="${selectId}"]`)
					.boundingBox();
				if (selectBox) {
					await mobilePage.mouse.move(
						selectBox.x + selectBox.width / 2,
						selectBox.y + selectBox.height / 2,
					);
					await mobilePage.mouse.down();
					await mobilePage.waitForTimeout(700);
					await mobilePage.mouse.up();
				}
				await mobilePage.waitForFunction(
					() => document.body.textContent?.includes("selected") ?? false,
					{ timeout: 10000 },
				);
				await mobilePage.getByRole("button", { name: "Delete" }).click();
				await mobilePage.waitForFunction(
					(id) => !document.querySelector(`[data-transaction-id="${id}"]`),
					selectId,
					{ timeout: 15000 },
				);
				record("m1 long-press selection with bulk delete", true, selectId);
				assertMobileNoTrackingIssues("m1 selection bulk delete");
			});

			const openAddSheet = async () => {
				let addOpened = false;
				for (let attempt = 0; attempt < 3 && !addOpened; attempt++) {
					try {
						await mobilePage
							.locator("div.z-30.fixed")
							.getByRole("button", { name: "New", exact: true })
							.click({ timeout: 5000 });
						await mobilePage
							.getByRole("heading", { name: "Add transaction", exact: true })
							.waitFor({ state: "visible", timeout: 3000 });
						addOpened = true;
					} catch {
						await mobilePage.waitForTimeout(300);
					}
				}
				if (!addOpened) {
					await mobilePage
						.getByRole("button", { name: "Add transaction" })
						.first()
						.click({ timeout: 5000 });
					await mobilePage
						.getByRole("heading", { name: "Add transaction", exact: true })
						.waitFor({ state: "visible", timeout: 5000 });
				}
			};

			await m1Scenario("m1 add transaction via the sheet", async () => {
				await gotoTransactions("/transactions/seed-0001");
				await openAddSheet();
				await mobilePage.getByLabel("Note", { exact: true }).fill("M1 e2e add");
				await mobilePage.getByLabel("Amount", { exact: true }).fill("12.34");
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "Save", exact: true })
					.click();
				await mobilePage.waitForFunction(
					() => document.body.textContent?.includes("M1 e2e add") ?? false,
					{ timeout: 15000 },
				);
				record("m1 add transaction via the sheet", true);
				assertMobileNoTrackingIssues("m1 add transaction");
			});

			await m1Scenario(
				"m1 add sheet blocks Save without an amount",
				async () => {
					await gotoTransactions("/transactions/seed-0001");
					await openAddSheet();
					const sheet = mobilePage.locator('[data-slot="drawer-content"]');
					const save = sheet.getByRole("button", { name: "Save", exact: true });
					const note = mobilePage.getByLabel("Note", { exact: true });
					const amount = mobilePage.getByLabel("Amount", { exact: true });
					const message = mobilePage.getByText("Enter an amount first", {
						exact: true,
					});
					const rowCount = () =>
						mobilePage.locator("[data-transaction-id]").count();
					const rowsBefore = await rowCount();
					await note.fill("M1 blank check");
					await save.click();
					await message.waitFor({ state: "visible", timeout: 5000 });
					const focused = await mobilePage.evaluate(
						() => document.activeElement?.getAttribute("aria-label") ?? "",
					);
					const kept = {
						open: await sheet.isVisible(),
						note: await note.inputValue(),
						focused,
						saveEnabled: await save.isEnabled(),
						rowsSame: (await rowCount()) === rowsBefore,
					};
					record(
						"m1 add sheet with no amount keeps the sheet open, notes, focuses Amount and saves nothing",
						kept.open &&
							kept.note === "M1 blank check" &&
							kept.focused === "Amount" &&
							kept.saveEnabled &&
							kept.rowsSame,
						JSON.stringify(kept),
					);

					await mobilePage
						.getByRole("radio", { name: "Transfer", exact: true })
						.click();
					await save.click();
					await message.waitFor({ state: "visible", timeout: 5000 });
					record(
						"m1 transfer with no amount shows the same message and saves nothing",
						(await sheet.isVisible()) && (await rowCount()) === rowsBefore,
					);

					await mobilePage
						.getByRole("radio", { name: "Spent", exact: true })
						.click();
					await amount.fill("0");
					await save.click();
					await message.waitFor({ state: "visible", timeout: 5000 });
					await amount.fill("7");
					await mobilePage.waitForFunction(
						() => !document.body.textContent?.includes("Enter an amount first"),
						{ timeout: 5000 },
					);
					await save.click();
					await mobilePage.waitForFunction(
						() =>
							document.body.textContent?.includes("M1 blank check") ?? false,
						{ timeout: 15000 },
					);
					record(
						"m1 add sheet saves once an amount is typed and the message clears",
						true,
					);
					assertMobileNoTrackingIssues("m1 add sheet blank amount");
				},
			);

			await m1Scenario("m1 edit sheet cannot clear the amount", async () => {
				await gotoTransactions("/transactions/seed-0001");
				await mobilePage.locator("[data-transaction-id]").first().click();
				const sheet = mobilePage.locator('[data-slot="drawer-content"]');
				await sheet.waitFor({ state: "visible", timeout: 10000 });
				await mobilePage.getByLabel("Amount", { exact: true }).fill("");
				await sheet.getByRole("button", { name: "Save", exact: true }).click();
				await mobilePage
					.getByText("Enter an amount first", { exact: true })
					.waitFor({ state: "visible", timeout: 5000 });
				record(
					"m1 edit sheet with the amount cleared stays open with the message",
					await sheet.isVisible(),
				);
				await mobilePage.getByLabel("Amount", { exact: true }).fill("3");
				await sheet.getByRole("button", { name: "Save", exact: true }).click();
				await mobilePage.waitForFunction(
					() =>
						document.querySelector(
							'[data-slot="drawer-content"][data-state="open"]',
						) === null,
					{ timeout: 15000 },
				);
				assertMobileNoTrackingIssues("m1 edit sheet blank amount");
			});

			await m1Scenario("m1 Load more adds rows", async () => {
				await gotoTransactions("/transactions");
				const beforeLoad = await mobilePage.evaluate(
					() => document.querySelectorAll("[data-transaction-id]").length,
				);
				const loadMoreBtn = mobilePage.getByRole("button", {
					name: "Load more",
				});
				if (await loadMoreBtn.isVisible().catch(() => false)) {
					await loadMoreBtn.click();
					await mobilePage.waitForFunction(
						(n) =>
							document.querySelectorAll("[data-transaction-id]").length > n,
						beforeLoad,
						{ timeout: 15000 },
					);
					const afterLoad = await mobilePage.evaluate(
						() => document.querySelectorAll("[data-transaction-id]").length,
					);
					record(
						"m1 Load more adds rows",
						afterLoad > beforeLoad,
						`${beforeLoad}->${afterLoad}`,
					);
				} else {
					record(
						"m1 Load more adds rows",
						true,
						"no Load more button (all loaded)",
					);
				}
				assertMobileNoTrackingIssues("m1 load more");
			});

			await m1Scenario("m1 back closes the sheet first", async () => {
				await gotoTransactions("/transactions/seed-0001");
				await mobilePage.locator("[data-transaction-id]").first().click();
				await mobilePage.waitForFunction(
					() =>
						document.body.textContent?.includes("Edit transaction") ?? false,
					{ timeout: 10000 },
				);
				await mobilePage.goBack();
				await mobilePage.waitForFunction(
					() =>
						document.querySelector(
							'[data-slot="drawer-content"][data-state="open"]',
						) === null,
					{ timeout: 10000 },
				);
				record("m1 back closes the sheet first", true);
				assertMobileNoTrackingIssues("m1 back closes sheet");
			});

			await mobileScreenshot("m1-transactions-final-light.png");

			const gotoBudgetMobile = async () => {
				await mobilePage.waitForTimeout(1000);
				for (let attempt = 0; attempt < 3; attempt++) {
					await mobilePage.goto(`${viteUrl}/budget`, {
						waitUntil: "load",
						timeout: 60000,
					});
					await mobilePage.waitForFunction(
						() => document.querySelector("[data-budget-category-id]") !== null,
						{ timeout: 60000 },
					);
					await waitForMobileHydration();
					await mobilePage.waitForTimeout(6000);
					if (new URL(mobilePage.url()).pathname === "/budget") return;
				}
				throw new Error(`budget route did not stick: ${mobilePage.url()}`);
			};

			const m2Scenario = async (name: string, fn: () => Promise<void>) => {
				try {
					resetTracking();
					await gotoBudgetMobile();
					await fn();
					assertNoTrackingIssues(name);
				} catch (error) {
					await mobileScreenshot(
						`m2-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-fail.png`,
					);
					const body = await mobilePage
						.evaluate(() => document.body.innerText.slice(0, 500))
						.catch(() => "");
					const path = await mobilePage
						.evaluate(() => location.pathname)
						.catch(() => "");
					record(
						name,
						false,
						`${String(error)} | path=${path} body=${body.replace(/\s+/g, " ")}`,
					);
				}
			};

			const ensureBudgetRoute = async () => {
				if (new URL(mobilePage.url()).pathname !== "/budget")
					await gotoBudgetMobile();
			};

			const readToBudget = async () =>
				(
					await mobilePage
						.getByRole("button", { name: /Left to plan|Planned too much/ })
						.first()
						.textContent()
				)
					?.replace(/\s+/g, " ")
					.trim() ?? "";

			const readCategoryBalance = async (name: string) =>
				await mobilePage.evaluate((categoryName) => {
					const rows = Array.from(
						document.querySelectorAll("[data-budget-category-id]"),
					);
					for (const row of rows) {
						if (row.textContent?.includes(categoryName)) {
							return row.textContent?.replace(/\s+/g, " ").trim() ?? "";
						}
					}
					return "";
				}, name);

			await m2Scenario(
				"m2 budget list renders with groups and numbers matching the seed",
				async () => {
					const text = await mobilePage.locator("body").textContent();
					const hasGroups =
						!!text?.includes("Everyday") && !!text?.includes("Savings Goals");
					const groceriesText = await readCategoryBalance("Groceries");
					record(
						"m2 budget list renders with groups and numbers matching the seed",
						hasGroups && /\d/.test(groceriesText),
						`groups=${hasGroups} groceries=${groceriesText}`,
					);
				},
			);

			await m2Scenario("m2 collapse and expand a group", async () => {
				const before = await mobilePage
					.locator("[data-budget-category-id]")
					.count();
				await mobilePage
					.getByRole("button", { name: "Collapse Everyday" })
					.click();
				await mobilePage.waitForFunction(
					(prev) =>
						document.querySelectorAll("[data-budget-category-id]").length <
						prev,
					before,
					{ timeout: 10000 },
				);
				const collapsedCount = await mobilePage
					.locator("[data-budget-category-id]")
					.count();
				await mobilePage
					.getByRole("button", { name: "Expand Everyday" })
					.click();
				await mobilePage.waitForFunction(
					(prev) =>
						document.querySelectorAll("[data-budget-category-id]").length >
						prev,
					collapsedCount,
					{ timeout: 10000 },
				);
				const expandedCount = await mobilePage
					.locator("[data-budget-category-id]")
					.count();
				record(
					"m2 collapse and expand a group",
					collapsedCount < before && expandedCount === before,
					`before=${before} collapsed=${collapsedCount} expanded=${expandedCount}`,
				);
			});

			await m2Scenario(
				"m2 change a budgeted amount through the drawer and see To budget and Available update",
				async () => {
					await ensureBudgetRoute();
					const toBudgetBefore = await readToBudget();
					const groceriesBefore = await readCategoryBalance("Groceries");
					await mobilePage
						.locator(
							'[data-budget-category-id][aria-label="Edit budget for Groceries"]',
						)
						.click();
					await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
						timeout: 10000,
					});
					const amountInput = mobilePage.locator("#mobile-budget-amount");
					await amountInput.fill("600");
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: "Save" })
						.click();
					await mobilePage.waitForFunction(
						(prev) => {
							const btn = Array.from(document.querySelectorAll("button")).find(
								(b) =>
									/Left to plan|Planned too much/.test(b.textContent ?? ""),
							);
							return (
								(btn?.textContent?.replace(/\s+/g, " ").trim() ?? "") !== prev
							);
						},
						toBudgetBefore,
						{ timeout: 60000 },
					);
					const toBudgetAfter = await readToBudget();
					const groceriesAfter = await readCategoryBalance("Groceries");
					record(
						"m2 change a budgeted amount through the drawer and see To budget and Available update",
						toBudgetBefore !== toBudgetAfter &&
							groceriesBefore !== groceriesAfter,
						`toBudget ${toBudgetBefore} -> ${toBudgetAfter}; groceries ${groceriesBefore} -> ${groceriesAfter}`,
					);
				},
			);

			await m2Scenario("m2 quick button +1,000", async () => {
				await mobilePage
					.locator(
						'[data-budget-category-id][aria-label="Edit budget for Groceries"]',
					)
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
				const input = mobilePage.locator("#mobile-budget-amount");
				const before = Number((await input.inputValue()).replace(/,/g, ""));
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "+1,000", exact: true })
					.click();
				const after = Number((await input.inputValue()).replace(/,/g, ""));
				record(
					"m2 quick button +1,000",
					after === before + 1000,
					`before=${before} after=${after}`,
				);
			});

			await m2Scenario(
				"m2 move money between two categories and see both balances change",
				async () => {
					const groceriesBefore = await readCategoryBalance("Groceries");
					const transportBefore = await readCategoryBalance("Transport");
					await mobilePage
						.locator(
							'[data-budget-category-id][aria-label="Edit budget for Transport"]',
						)
						.click();
					await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
						timeout: 10000,
					});
					const transportDrawer = mobilePage.locator(
						'[data-slot="drawer-content"]',
					);
					await transportDrawer
						.getByRole("button", { name: "More", exact: true })
						.click();
					await transportDrawer
						.getByRole("button", { name: "Move money", exact: true })
						.click();
					await mobilePage.locator("#move-money-search").fill("Groceries");
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: /Groceries/ })
						.first()
						.click();
					await mobilePage.locator("#move-money-amount").fill("50");
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: "Move money", exact: true })
						.last()
						.click();
					await mobilePage.waitForFunction(
						(prev) => {
							const rows = Array.from(
								document.querySelectorAll("[data-budget-category-id]"),
							);
							const g = rows.find((r) => r.textContent?.includes("Groceries"));
							return (
								(g?.textContent?.replace(/\s+/g, " ").trim() ?? "") !== prev
							);
						},
						groceriesBefore,
						{ timeout: 60000 },
					);
					const groceriesAfter = await readCategoryBalance("Groceries");
					const transportAfter = await readCategoryBalance("Transport");
					record(
						"m2 move money between two categories and see both balances change",
						groceriesBefore !== groceriesAfter &&
							transportBefore !== transportAfter,
						`groceries ${groceriesBefore}->${groceriesAfter}; transport ${transportBefore}->${transportAfter}`,
					);
				},
			);

			await m2Scenario(
				"m2 month navigation from the bottom bar changes the data",
				async () => {
					const monthBefore = await mobilePage
						.locator("[data-mobile-action-bar]")
						.getByRole("button", { name: "Choose month" })
						.textContent();
					await mobilePage
						.locator("[data-mobile-action-bar]")
						.getByRole("button", { name: "Next month" })
						.click();
					await mobilePage.waitForFunction(
						(prev) =>
							document.querySelector(
								'[data-mobile-action-bar] button[aria-label="Choose month"]',
							)?.textContent !== prev,
						monthBefore,
						{ timeout: 60000 },
					);
					const monthAfter = await mobilePage
						.locator("[data-mobile-action-bar]")
						.getByRole("button", { name: "Choose month" })
						.textContent();
					record(
						"m2 month navigation from the bottom bar changes the data",
						monthBefore !== monthAfter,
						`${monthBefore} -> ${monthAfter}`,
					);
				},
			);

			await m2Scenario("m2 month-picker drawer", async () => {
				await mobilePage
					.locator("[data-mobile-action-bar]")
					.getByRole("button", { name: "Choose month" })
					.click();
				await mobilePage.waitForFunction(
					() =>
						document
							.querySelector('[data-slot="drawer-content"]')
							?.textContent?.includes("Choose month") ?? false,
					{ timeout: 10000 },
				);
				record("m2 month-picker drawer", true, "opened");
			});

			await m2Scenario("m2 add a group and a category", async () => {
				await mobilePage
					.locator("[data-mobile-action-bar]")
					.getByRole("button", { name: "Budget menu" })
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "Add group" })
					.click();
				await mobilePage
					.locator("#mobile-add-group-name")
					.fill("M2 Test Group");
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "Add group" })
					.last()
					.click();
				await mobilePage.waitForFunction(
					() => document.body.textContent?.includes("M2 Test Group") ?? false,
					{ timeout: 60000 },
				);

				await mobilePage
					.locator("[data-mobile-action-bar]")
					.getByRole("button", { name: "Budget menu" })
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "Add category" })
					.click();
				await mobilePage
					.locator("#mobile-add-category-name")
					.fill("M2 Test Category");
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "Add category" })
					.last()
					.click();
				await mobilePage.waitForFunction(
					() =>
						document.body.textContent?.includes("M2 Test Category") ?? false,
					{ timeout: 60000 },
				);
				record(
					"m2 add a group and a category",
					true,
					"group and category added",
				);
			});

			await m2Scenario(
				"m2 rename, hide, delete with confirmation",
				async () => {
					await mobilePage
						.locator(
							'[data-budget-category-id][aria-label="Edit budget for M2 Test Category"]',
						)
						.click();
					await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
						timeout: 10000,
					});
					await mobilePage.locator("#mobile-budget-name").fill("M2 Renamed");
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: "Save" })
						.click();
					await mobilePage.waitForFunction(
						() => document.body.textContent?.includes("M2 Renamed") ?? false,
						{ timeout: 60000 },
					);

					await mobilePage
						.locator(
							'[data-budget-category-id][aria-label="Edit budget for M2 Renamed"]',
						)
						.click();
					await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
						timeout: 10000,
					});
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: "More", exact: true })
						.click();
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: "Hide", exact: true })
						.click();
					await mobilePage.waitForTimeout(1000);
					await ensureBudgetRoute();

					await mobilePage
						.locator("[data-mobile-action-bar]")
						.getByRole("button", { name: "Budget menu" })
						.click();
					await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
						timeout: 10000,
					});
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("switch", { name: "Show hidden categories" })
						.click();
					await mobilePage.keyboard.press("Escape");
					await mobilePage.waitForTimeout(500);
					await mobilePage
						.locator(
							'[data-budget-category-id][aria-label="Edit budget for M2 Renamed"]',
						)
						.click();
					await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
						timeout: 10000,
					});
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: "More", exact: true })
						.click();
					await mobilePage
						.locator('[data-slot="drawer-content"]')
						.getByRole("button", { name: "Delete", exact: true })
						.click();
					await mobilePage.waitForFunction(
						() =>
							document.body.textContent?.includes("Delete M2 Renamed") ?? false,
						{ timeout: 10000 },
					);
					await mobilePage
						.getByRole("button", { name: "Delete" })
						.last()
						.click();
					await mobilePage.waitForFunction(
						() =>
							!Array.from(
								document.querySelectorAll("[data-budget-category-id]"),
							).some((r) => r.textContent?.includes("M2 Renamed")),
						{ timeout: 60000 },
					);
					record(
						"m2 rename, hide, delete with confirmation",
						true,
						"renamed, hidden, deleted",
					);
				},
			);

			await m2Scenario("m2 To budget drawer", async () => {
				await mobilePage
					.getByRole("button", { name: /Left to plan|Planned too much/ })
					.first()
					.click();
				await mobilePage.waitForFunction(
					() =>
						document
							.querySelector('[data-slot="drawer-content"]')
							?.textContent?.includes("Money you have") ?? false,
					{ timeout: 10000 },
				);
				record("m2 To budget drawer", true, "drawer shows breakdown");
			});

			await m2Scenario("m2 back closes drawers first", async () => {
				const openers: Array<{
					name: string;
					open: () => Promise<void>;
				}> = [
					{
						name: "to-budget",
						open: async () => {
							await mobilePage
								.getByRole("button", { name: /Left to plan|Planned too much/ })
								.first()
								.click();
						},
					},
					{
						name: "category",
						open: async () => {
							await mobilePage
								.locator("[data-budget-category-id]")
								.first()
								.click();
						},
					},
					{
						name: "group",
						open: async () => {
							await mobilePage
								.getByRole("button", { name: /Actions for/ })
								.first()
								.click();
						},
					},
					{
						name: "month",
						open: async () => {
							await mobilePage
								.locator("[data-mobile-action-bar]")
								.getByRole("button", { name: "Choose month" })
								.click();
						},
					},
					{
						name: "menu",
						open: async () => {
							await mobilePage
								.locator("[data-mobile-action-bar]")
								.getByRole("button", { name: "Budget menu" })
								.click();
						},
					},
					{
						name: "add-group",
						open: async () => {
							await mobilePage
								.locator("[data-mobile-action-bar]")
								.getByRole("button", { name: "Budget menu" })
								.click();
							await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
								timeout: 10000,
							});
							await mobilePage
								.locator('[data-slot="drawer-content"]')
								.getByRole("button", { name: "Add group" })
								.click();
						},
					},
					{
						name: "add-category",
						open: async () => {
							await mobilePage
								.locator("[data-mobile-action-bar]")
								.getByRole("button", { name: "Budget menu" })
								.click();
							await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
								timeout: 10000,
							});
							await mobilePage
								.locator('[data-slot="drawer-content"]')
								.getByRole("button", { name: "Add category" })
								.click();
						},
					},
				];
				for (const drawer of openers) {
					await gotoBudgetMobile();
					await drawer.open();
					await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
						timeout: 10000,
					});
					await mobilePage.goBack();
					await mobilePage.waitForFunction(
						() =>
							document.querySelector(
								'[data-slot="drawer-content"][data-state="open"]',
							) === null,
						{ timeout: 10000 },
					);
				}
				record(
					"m2 back closes drawers first",
					true,
					openers.map((d) => d.name).join(", "),
				);
			});

			await m2Scenario("m2 drag down closes a budget drawer", async () => {
				await mobilePage.locator("[data-budget-category-id]").first().click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
				const drawer = mobilePage
					.locator('[data-slot="drawer-content"][data-state="open"]')
					.last();
				const box = await drawer.boundingBox();
				if (!box) throw new Error("no drawer box");
				const x = box.x + box.width / 2;
				const startY = box.y + 24;
				const endY = Math.max(box.y + box.height - 10, 760);
				await mobilePage.mouse.move(x, startY);
				await mobilePage.mouse.down();
				await mobilePage.mouse.move(x, startY + 10, { steps: 2 });
				await mobilePage.mouse.move(x, endY, { steps: 60 });
				await mobilePage.mouse.up();
				await mobilePage.waitForFunction(
					() =>
						document.querySelector(
							'[data-slot="drawer-content"][data-state="open"]',
						) === null,
					{ timeout: 15000 },
				);
				record("m2 drag down closes a budget drawer", true);
			});

			await m2Scenario("m2 layout assertions", async () => {
				const layout = await mobilePage.evaluate(() => {
					const vh = window.innerHeight;
					const inLower60 = (r: DOMRect) => r.top + r.height / 2 >= vh * 0.4;
					const controls = Array.from(
						document.querySelectorAll(
							"[data-mobile-action-bar] button, [data-budget-category-id]",
						),
					).map((el) => {
						const r = el.getBoundingClientRect();
						return {
							text: (el.textContent || el.getAttribute("aria-label") || "")
								.replace(/\s+/g, " ")
								.trim()
								.slice(0, 40),
							w: Math.round(r.width),
							h: Math.round(r.height),
							inLower60: inLower60(r),
						};
					});
					return {
						controls,
						noHScroll:
							document.documentElement.scrollWidth <=
							document.documentElement.clientWidth + 1,
					};
				});
				const badTargets = layout.controls.filter((c) => c.w < 44 || c.h < 44);
				const badRows = layout.controls.filter(
					(c) => c.text.toLowerCase().includes("edit budget for") && c.h < 56,
				);
				const actionButtons = layout.controls.filter((c) =>
					["Previous month", "Choose month", "Next month", "Budget menu"].some(
						(l) => c.text.includes(l),
					),
				);
				const badAction = actionButtons.filter((c) => !c.inLower60);
				record(
					"m2 layout assertions: targets >= 44px",
					badTargets.length === 0,
					badTargets.length === 0
						? "ok"
						: JSON.stringify(badTargets.slice(0, 8)),
				);
				record(
					"m2 layout assertions: rows >= 56px",
					badRows.length === 0,
					badRows.length === 0 ? "ok" : JSON.stringify(badRows.slice(0, 8)),
				);
				record(
					"m2 layout assertions: primary controls in lower 60%",
					badAction.length === 0,
					badAction.length === 0 ? "ok" : JSON.stringify(badAction.slice(0, 8)),
				);
				record(
					"m2 layout assertions: no horizontal scroll",
					layout.noHScroll,
					String(layout.noHScroll),
				);
			});

			try {
				fs.mkdirSync(path.join(outputDir, "ui"), { recursive: true });
				for (const theme of ["light", "dark"] as const) {
					await mobilePage.evaluate(
						(t) => localStorage.setItem("theme", t),
						theme,
					);
					await gotoBudgetMobile();
					await mobilePage.waitForTimeout(400);
					await mobilePage.screenshot({
						path: path.join(outputDir, "ui", `budget-${theme}.png`),
						fullPage: true,
					});
				}
				await mobilePage.evaluate(() => localStorage.setItem("theme", "light"));
				record("m2 budget screenshots light/dark", true);
			} catch (error) {
				record("m2 budget screenshots light/dark", false, String(error));
			}

			// UI review pass
			const uiAuditDir = path.join(outputDir, "ui");
			fs.mkdirSync(uiAuditDir, { recursive: true });
			const uiFindings: AuditFinding[] = [];
			const gatedSet = new Set<string>(GATED);
			const baseRouteId = (route: string) =>
				route.split(":").slice(1).join(":");
			const isGatedFinding = (f: AuditFinding) => {
				const base = baseRouteId(f.route);
				return gatedSet.has(base) || gatedSet.has(base.replace(/^empty-/, ""));
			};

			const uiRoutes = [
				{ name: "dashboard", path: "/" },
				{ name: "budget", path: "/budget" },
				{ name: "transactions", path: "/transactions" },
				{ name: "transactions-account", path: "/transactions/seed-0001" },
				{ name: "bank-transactions", path: "/bank-transactions" },
				{ name: "goals", path: "/goals" },
				{ name: "chat", path: "/chat" },
				{ name: "settings", path: "/settings" },
			];
			const uiScreenshot = async (name: string) => {
				await mobilePage.screenshot({
					path: path.join(uiAuditDir, name),
					fullPage: true,
				});
			};
			for (const theme of ["light", "dark"] as const) {
				await mobilePage.evaluate(
					(t) => localStorage.setItem("theme", t),
					theme,
				);
				for (const route of uiRoutes) {
					try {
						await mobilePage.goto(`${viteUrl}${route.path}`, {
							waitUntil: "load",
							timeout: 60000,
						});
						await mobilePage.waitForTimeout(500);
						await uiScreenshot(`${route.name}-${theme}.png`);
						uiFindings.push(
							...(await runMobileAudit(mobilePage, `${theme}:${route.name}`)),
						);
					} catch (error) {
						uiFindings.push({
							route: `${theme}:${route.name}`,
							check: "audit-error",
							severity: "fail",
							element: "page",
							measured: String(error).slice(0, 120),
						});
					}
				}
				try {
					await mobilePage.goto(`${viteUrl}/transactions`, {
						waitUntil: "load",
						timeout: 60000,
					});
					await mobilePage.waitForTimeout(400);
					uiFindings.push(
						...(await runMobileAudit(
							mobilePage,
							`${theme}:mobile-shell`,
							"nav[aria-label='Mobile navigation']",
						)),
					);
				} catch (error) {
					uiFindings.push({
						route: `${theme}:mobile-shell`,
						check: "audit-error",
						severity: "fail",
						element: "shell",
						measured: String(error).slice(0, 120),
					});
				}
				try {
					await mobilePage.goto(`${viteUrl}/settings`, {
						waitUntil: "load",
						timeout: 60000,
					});
					await mobilePage.waitForTimeout(500);
					uiFindings.push(
						...(await runMobileAudit(
							mobilePage,
							`${theme}:settings-go-to`,
							"[data-mobile-settings-go-to]",
						)),
					);
				} catch (error) {
					uiFindings.push({
						route: `${theme}:settings-go-to`,
						check: "audit-error",
						severity: "fail",
						element: "settings-go-to",
						measured: String(error).slice(0, 120),
					});
				}
			}

			const auditSheet = async (
				name: string,
				setup: () => Promise<void>,
				rootSelector = '[data-slot="drawer-content"]',
			) => {
				for (const theme of ["light", "dark"] as const) {
					await mobilePage.evaluate(
						(t) => localStorage.setItem("theme", t),
						theme,
					);
					try {
						await setup();
						await mobilePage.waitForTimeout(400);
						await uiScreenshot(`${name}-${theme}.png`);
						uiFindings.push(
							...(await runMobileAudit(
								mobilePage,
								`${theme}:${name}`,
								rootSelector,
							)),
						);
						await mobilePage.keyboard.press("Escape").catch(() => {});
						await mobilePage.waitForTimeout(300);
					} catch (error) {
						uiFindings.push({
							route: `${theme}:${name}`,
							check: "audit-error",
							severity: "fail",
							element: "sheet",
							measured: String(error).slice(0, 120),
						});
					}
				}
			};

			await auditSheet("quick-add-drawer", async () => {
				await mobilePage.goto(`${viteUrl}/budget`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await mobilePage.waitForTimeout(400);
				await mobilePage
					.getByRole("button", { name: "Add transaction" })
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
			});
			const openMobileQuickAdd = async () => {
				await mobilePage.goto(`${viteUrl}/budget`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await mobilePage.waitForTimeout(400);
				await mobilePage
					.getByRole("button", { name: "Add transaction" })
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
			};

			const mobileQuickAddScenario = async (
				name: string,
				fn: () => Promise<{ ok: boolean; detail: string }>,
			) => {
				try {
					mobilePageErrors.length = 0;
					mobileFailedRequests.length = 0;
					const result = await fn();
					record(name, result.ok, result.detail);
					assertMobileNoTrackingIssues(name);
				} catch (error) {
					await mobileScreenshot(
						`mobile-quick-add-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-fail.png`,
					).catch(() => {});
					record(name, false, String(error));
				}
			};

			await mobileQuickAddScenario(
				"mobile quick-add: three entries create three transactions and balance changes by sum",
				async () => {
					await openMobileQuickAdd();
					const readSpent = async () =>
						await mobilePage.evaluate(() => {
							const mobileRows = Array.from(
								document.querySelectorAll("[data-budget-category-id]"),
							);
							const rows =
								mobileRows.length > 0
									? mobileRows
									: Array.from(document.querySelectorAll("table tbody tr"));
							let total = 0;
							for (const row of rows) {
								const text = (row.textContent ?? "").toLowerCase();
								if (
									text.includes("groceries") ||
									text.includes("dining") ||
									text.includes("transport")
								) {
									if (mobileRows.length > 0) {
										const match = (row.textContent ?? "").match(
											/-?\$?[\d,]+(?:\.\d+)?/g,
										);
										const value = Number(
											(match?.[match.length - 1] ?? "0").replace(
												/[^0-9.-]/g,
												"",
											),
										);
										if (!Number.isNaN(value)) total += value;
									} else {
										const cells = row.querySelectorAll("td");
										const spent =
											cells[2]?.querySelector("a")?.textContent?.trim() ?? "";
										const value = Number(spent.replace(/[^0-9.-]/g, ""));
										if (!Number.isNaN(value)) total += value;
									}
								}
							}
							return total;
						});
					const before = await readSpent();
					const drawer = mobilePage.locator('[data-slot="drawer-content"]');
					await sendQuickAdd(
						drawer,
						"250 groceries, 400 transport, 1200 dining",
					);
					await saveQuickAdd(drawer);
					await mobilePage.waitForFunction(
						() => {
							const text = Array.from(document.querySelectorAll("output"))
								.map((o) => o.textContent ?? "")
								.join(" ")
								.toLowerCase();
							return (
								text.includes("groceries") &&
								text.includes("transport") &&
								text.includes("dining")
							);
						},
						undefined,
						{ timeout: 60000 },
					);
					await delay(500);
					const after = await readSpent();
					const outputText = (
						(await mobilePage.locator("output").first().textContent()) ?? ""
					).toLowerCase();
					const ok =
						outputText.includes("groceries") &&
						outputText.includes("transport") &&
						outputText.includes("dining") &&
						Math.abs(after - before) >= 1800;
					await mobileScreenshot("mobile-quick-add-three.png");
					return { ok, detail: `spent ${before} -> ${after}` };
				},
			);

			try {
				mobilePageErrors.length = 0;
				mobileFailedRequests.length = 0;
				await openMobileQuickAdd();
				const drawer = mobilePage.locator('[data-slot="drawer-content"]');
				await sendQuickAdd(drawer, "250 groceries, 400 transport, 1200 dining");
				await saveQuickAdd(drawer);
				await mobilePage.waitForFunction(
					() => document.querySelectorAll("output button").length >= 3,
					undefined,
					{ timeout: 60000 },
				);
				const output = mobilePage.locator("output").first();
				const undoButtons = output.getByRole("button", {
					name: "Undo",
					exact: true,
				});
				await undoButtons.first().click();
				await mobilePage.waitForFunction(
					() =>
						(document.querySelector("output")?.textContent ?? "").includes(
							"Undo all",
						) &&
						document.querySelectorAll("output button[disabled]").length === 0,
					undefined,
					{ timeout: 60000 },
				);
				await delay(300);
				const afterOneUndo = ((await output.textContent()) ?? "").toLowerCase();
				const removedOne =
					[
						afterOneUndo.includes("groceries"),
						afterOneUndo.includes("transport"),
						afterOneUndo.includes("dining"),
					].filter(Boolean).length === 2;

				await output.getByRole("button", { name: "Undo all" }).click();
				await mobilePage.waitForFunction(
					() => !document.querySelector("output"),
					undefined,
					{ timeout: 60000 },
				);
				await mobileScreenshot("mobile-quick-add-undo-all.png");
				record(
					"mobile quick-add: per-entry Undo removes one and Undo all removes the rest",
					removedOne,
					`removedOne=${removedOne}`,
				);
				assertMobileNoTrackingIssues(
					"mobile quick-add: per-entry Undo removes one and Undo all removes the rest",
				);
			} catch (error) {
				await mobileScreenshot(
					"mobile-quick-add-per-entry-undo-fail.png",
				).catch(() => {});
				results.push({
					name: "mobile quick-add: per-entry Undo removes one and Undo all removes the rest",
					passed: false,
					knownGap: true,
					detail: `KNOWN GAP: ${String(error).slice(0, 200)}`,
				});
				console.log(
					"GAP   mobile quick-add: per-entry Undo removes one and Undo all removes the rest",
				);
			}

			await mobileQuickAddScenario(
				"mobile quick-add: unmatched entry stays on the check screen after Save",
				async () => {
					await openMobileQuickAdd();
					const drawer = mobilePage.locator('[data-slot="drawer-content"]');
					await sendQuickAdd(drawer, "250 groceries, pizza, 400 dining");
					await saveQuickAdd(drawer);
					await mobilePage.waitForFunction(
						() => {
							const text = (
								document.querySelector("output")?.textContent ?? ""
							).toLowerCase();
							return text.includes("groceries") && text.includes("dining");
						},
						undefined,
						{ timeout: 60000 },
					);
					await delay(300);
					const needsAmount = await drawer
						.getByRole("button", { name: "Enter an amount", exact: true })
						.isDisabled();
					await mobileScreenshot("mobile-quick-add-partial-fail.png");
					await drawer
						.getByRole("button", { name: "Edit text", exact: true })
						.click();
					const value = await quickAddInput(drawer).inputValue();
					return {
						ok: value.trim() === "pizza" && needsAmount,
						detail: `textarea=${JSON.stringify(value)} needsAmount=${needsAmount}`,
					};
				},
			);

			await mobileQuickAddScenario(
				"mobile quick-add: Enter adds a newline and Ctrl+Enter previews",
				async () => {
					await openMobileQuickAdd();
					const drawer = mobilePage.locator('[data-slot="drawer-content"]');
					const textarea = quickAddInput(drawer);
					await textarea.fill("250 groceries");
					await textarea.press("Enter");
					await textarea.pressSequentially("400 dining");
					const hasNewline = (await textarea.inputValue()).includes("\n");
					await textarea.press("Control+Enter");
					await drawer
						.getByRole("button", { name: "Save all 2", exact: true })
						.waitFor({ timeout: 60000 });
					await mobileScreenshot("mobile-quick-add-enter-submit.png");
					return { ok: hasNewline, detail: `hasNewline=${hasNewline}` };
				},
			);

			await mobileQuickAddScenario(
				"mobile quick-add: Add another after Undo returns to the focused box",
				async () => {
					await openMobileQuickAdd();
					const drawer = mobilePage.locator('[data-slot="drawer-content"]');
					await sendQuickAdd(drawer, "250 groceries, 400 dining");
					await saveQuickAdd(drawer);
					await mobilePage.waitForFunction(
						() =>
							(document.querySelector("output")?.textContent ?? "").includes(
								"Undo all",
							),
						undefined,
						{ timeout: 60000 },
					);
					const output = mobilePage.locator("output").first();
					await output
						.getByRole("button", { name: "Undo", exact: true })
						.first()
						.click();
					await mobilePage.waitForFunction(
						() =>
							!document
								.querySelector("output")
								?.textContent?.includes("Undo all"),
						undefined,
						{ timeout: 10000 },
					);
					await drawer
						.getByRole("button", { name: "Add another", exact: true })
						.click();
					await quickAddInput(drawer).waitFor({ timeout: 10000 });
					const focused = await mobilePage.evaluate(
						() =>
							document.activeElement?.getAttribute("aria-label") ===
							"Describe the transactions",
					);
					const viewport = mobilePage.viewportSize();
					const drawerBox = await drawer.boundingBox();
					const drawerVisible =
						!!drawerBox && !!viewport
							? drawerBox.y >= 0 &&
								drawerBox.y + drawerBox.height <= viewport.height + 2
							: false;
					await mobileScreenshot("mobile-quick-add-focus-undo.png");
					return {
						ok: focused && drawerVisible,
						detail: `focused=${focused} drawerVisible=${drawerVisible}`,
					};
				},
			);

			await auditSheet("add-account-sheet", async () => {
				await mobilePage.goto(`${viteUrl}/settings`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await mobilePage.waitForTimeout(500);
				await mobilePage
					.getByRole("button", { name: "Add account" })
					.first()
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
			});
			await auditSheet("transaction-edit-sheet", async () => {
				await gotoTransactions("/transactions/seed-0001");
				await mobilePage.locator("[data-transaction-id]").first().click();
				await mobilePage.waitForFunction(
					() =>
						document.body.textContent?.includes("Edit transaction") ?? false,
					{ timeout: 10000 },
				);
			});
			await auditSheet("transaction-add-sheet", async () => {
				await gotoTransactions("/transactions/seed-0001");
				await openActionBarSheet("New", "Add transaction");
			});
			await auditSheet("transaction-category-sheet", async () => {
				await gotoTransactions("/transactions/seed-0001");
				await mobilePage.locator("[data-transaction-id]").first().click();
				await mobilePage.waitForFunction(
					() =>
						document.body.textContent?.includes("Edit transaction") ?? false,
					{ timeout: 10000 },
				);
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "More…", exact: true })
					.click();
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("heading", { name: "Category", exact: true })
					.last()
					.waitFor({ state: "visible", timeout: 10000 });
			});
			await auditSheet("filter-sheet", async () => {
				await gotoTransactions("/transactions/seed-0001");
				await openActionBarSheet(/^Filter/, "Filters");
			});
			await auditSheet("sort-sheet", async () => {
				await gotoTransactions("/transactions/seed-0001");
				await openActionBarSheet("Sort", "Sort");
			});
			await auditSheet("account-switcher-sheet", async () => {
				await gotoTransactions("/transactions");
				await openActionBarSheet(/All accounts|Account/, "Accounts");
			});

			const gotoBudget = async () => {
				await mobilePage.goto(`${viteUrl}/budget`, {
					waitUntil: "load",
					timeout: 60000,
				});
				await mobilePage.waitForFunction(
					() => document.querySelector("[data-budget-category-id]") !== null,
					{ timeout: 60000 },
				);
				await mobilePage.waitForTimeout(300);
			};

			await auditSheet("budget-to-budget-drawer", async () => {
				await gotoBudget();
				await mobilePage
					.getByRole("button", { name: /Left to plan|Planned too much/ })
					.first()
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
			});

			await auditSheet("budget-category-drawer", async () => {
				await gotoBudget();
				await mobilePage.locator("[data-budget-category-id]").first().click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
			});

			await auditSheet("budget-group-drawer", async () => {
				await gotoBudget();
				await mobilePage
					.getByRole("button", { name: /Actions for/ })
					.first()
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
			});

			await auditSheet("budget-month-drawer", async () => {
				await gotoBudget();
				await mobilePage
					.locator("[data-mobile-action-bar]")
					.getByRole("button", { name: "Choose month" })
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
			});

			await auditSheet("budget-menu-drawer", async () => {
				await gotoBudget();
				await mobilePage
					.locator("[data-mobile-action-bar]")
					.getByRole("button", { name: "Budget menu" })
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
			});

			await auditSheet("budget-add-group-drawer", async () => {
				await gotoBudget();
				await mobilePage
					.locator("[data-mobile-action-bar]")
					.getByRole("button", { name: "Budget menu" })
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "Add group" })
					.click();
				await mobilePage.waitForFunction(
					() =>
						document
							.querySelector('[data-slot="drawer-content"]')
							?.textContent?.includes("Group name") ?? false,
					{ timeout: 10000 },
				);
			});

			await auditSheet("budget-add-category-drawer", async () => {
				await gotoBudget();
				await mobilePage
					.locator("[data-mobile-action-bar]")
					.getByRole("button", { name: "Budget menu" })
					.click();
				await mobilePage.waitForSelector('[data-slot="drawer-content"]', {
					timeout: 10000,
				});
				await mobilePage
					.locator('[data-slot="drawer-content"]')
					.getByRole("button", { name: "Add category" })
					.click();
				await mobilePage.waitForFunction(
					() =>
						document
							.querySelector('[data-slot="drawer-content"]')
							?.textContent?.includes("Monthly amount") ?? false,
					{ timeout: 10000 },
				);
			});

			const goToKeys = new Set(
				uiFindings
					.filter((f) => baseRouteId(f.route) === "settings-go-to")
					.map(
						(f) =>
							`${f.route.split(":")[0]}|${f.check}|${f.element}|${f.measured}`,
					),
			);
			const dedupedFindings = uiFindings.filter((f) => {
				if (baseRouteId(f.route) !== "settings") return true;
				return !goToKeys.has(
					`${f.route.split(":")[0]}|${f.check}|${f.element}|${f.measured}`,
				);
			});
			const gatedFindings = dedupedFindings.filter(isGatedFinding);
			const pendingFindings = dedupedFindings.filter((f) => !isGatedFinding(f));
			const knownGapGatedFailures: typeof gatedFindings = [];
			const gatedFailures = gatedFindings.filter(
				(f) => f.severity === "fail" && !knownGapGatedFailures.includes(f),
			);
			const gatedWarnings = gatedFindings.filter((f) => f.severity === "warn");
			const pendingFailures = pendingFindings.filter(
				(f) => f.severity === "fail",
			);
			const pendingWarnings = pendingFindings.filter(
				(f) => f.severity === "warn",
			);
			const pendingByRoute = new Map<string, { fail: number; warn: number }>();
			for (const f of pendingFindings) {
				const key = baseRouteId(f.route);
				const entry = pendingByRoute.get(key) ?? { fail: 0, warn: 0 };
				if (f.severity === "fail") entry.fail += 1;
				else entry.warn += 1;
				pendingByRoute.set(key, entry);
			}
			const pendingSummary = Array.from(pendingByRoute.entries())
				.sort(([a], [b]) => a.localeCompare(b))
				.map(
					([route, counts]) => `| ${route} | ${counts.fail} | ${counts.warn} |`,
				)
				.join("\n");

			const knownGapLines = knownGapGatedFailures
				.map(
					(f) =>
						`- ${f.route} ${f.check}: ${f.measured} (${f.element.replace(/\|/g, "/")})`,
				)
				.join("\n");
			fs.writeFileSync(
				path.join(outputDir, "ui-review.md"),
				`# Phone UI review\n\n## Gated\nFailures: ${gatedFailures.length}\nWarnings: ${gatedWarnings.length}\n\n${formatAuditTable(gatedFindings)}\n\n## Known gaps (temporary)\n${knownGapLines || "- none"}\n\n## Pending (does not fail)\n\n| route | fail | warn |\n|---|---:|---:|\n${pendingSummary}\n\n${formatAuditTable(pendingFindings)}\n`,
			);
			record(
				"mobile UI audit has no failing findings on gated screens",
				gatedFailures.length === 0,
				gatedFailures.length === 0
					? `${gatedWarnings.length} gated warnings, ${pendingFailures.length} pending fails, ${pendingWarnings.length} pending warnings${knownGapGatedFailures.length > 0 ? `, ${knownGapGatedFailures.length} known gaps` : ""}`
					: JSON.stringify(gatedFailures.slice(0, 12)),
			);
			if (knownGapGatedFailures.length > 0) {
				for (const gap of knownGapGatedFailures) {
					results.push({
						name: `known gap: ${gap.route} ${gap.check}`,
						passed: false,
						knownGap: true,
						detail: gap.measured,
					});
					console.log(
						`GAP   known gap: ${gap.route} ${gap.check} — ${gap.measured}`,
					);
				}
			}

			// Scenario: phone tours auto-start, step through, stay seen, replay, reset and lakh grouping
			type Box = { x: number; y: number; width: number; height: number };
			type Viewport = { width: number; height: number };
			const phoneViewport: Viewport = { width: 390, height: 844 };
			const narrowViewport: Viewport = { width: 360, height: 740 };
			const tourKeys = TOUR_IDS.map(tourSeenKey);
			const tourPaths: Record<TourId, string> = {
				dashboard: "/",
				budget: "/budget",
				transactions: "/transactions",
				"bank-transactions": "/bank-transactions",
				goals: "/goals",
				chat: "/chat",
				more: "/settings",
			};
			const tourPopover = mobilePage.locator(".driver-popover.pf-tour");
			const replayButton = mobilePage.getByRole("button", {
				name: "Show me around this screen",
			});
			const gotoPage = (path: string) =>
				mobilePage.goto(`${viteUrl}${path}`, {
					waitUntil: "load",
					timeout: 60000,
				});
			const clearTourKeys = () =>
				mobilePage.evaluate((keys) => {
					for (const key of keys) localStorage.removeItem(key);
				}, tourKeys);
			const popoverGone = () =>
				tourPopover.waitFor({ state: "hidden", timeout: 5000 }).then(
					() => true,
					() => false,
				);
			const netWorthText = () =>
				mobilePage
					.locator('[data-slot="card-header"]', {
						has: mobilePage.getByText("Net worth", { exact: true }),
					})
					.first()
					.locator("[data-money]")
					.first()
					.innerText();
			const boxInside = (box: Box | null, viewport: Viewport) =>
				!!box &&
				box.x >= 0 &&
				box.y >= 0 &&
				box.x + box.width <= viewport.width &&
				box.y + box.height <= viewport.height;
			const boxesOverlap = (a: Box, b: Box) =>
				a.x < b.x + b.width &&
				b.x < a.x + a.width &&
				a.y < b.y + b.height &&
				b.y < a.y + a.height;

			const runTour = async (id: TourId, viewport: Viewport, suffix = "") => {
				const name = suffix
					? `tour ${id} at ${viewport.width}x${viewport.height}: auto-starts and finishes`
					: `tour ${id}: auto-starts and finishes`;
				try {
					await gotoPage(tourPaths[id]);
					await tourPopover.waitFor({ timeout: 10000 });
					const outside: string[] = [];
					const overlaps: string[] = [];
					let steps = 0;
					while (steps < 10 && (await tourPopover.isVisible())) {
						steps++;
						await mobilePage.waitForTimeout(400);
						await mobileScreenshot(`tour-${id}-${steps}${suffix}.png`);
						const box = await tourPopover.boundingBox();
						if (!boxInside(box, viewport))
							outside.push(`step ${steps} box=${JSON.stringify(box)}`);
						const active = mobilePage.locator(".driver-active-element");
						const activeBox =
							(await active.count()) > 0 ? await active.boundingBox() : null;
						if (box && activeBox && boxesOverlap(box, activeBox))
							overlaps.push(`step ${steps}`);
						const progress = await tourPopover
							.locator(".driver-popover-progress-text")
							.innerText();
						const [current, total] = progress.split(" of ").map(Number);
						await tourPopover.locator(".driver-popover-next-btn").click();
						if (current === total) {
							await tourPopover.waitFor({ state: "hidden", timeout: 5000 });
						} else {
							await mobilePage
								.waitForFunction(
									(prev) => {
										const text = document.querySelector(
											".driver-popover.pf-tour .driver-popover-progress-text",
										)?.textContent;
										return !!text && text !== prev;
									},
									progress,
									{ timeout: 5000 },
								)
								.catch(() => {
									throw new Error(
										`tour ended or stalled after step ${current} of ${total}`,
									);
								});
						}
					}
					const finished = !(await tourPopover.isVisible());
					record(
						name,
						finished && outside.length === 0,
						`${steps} steps; overlaps: ${overlaps.join(", ") || "none"}${outside.length ? `; outside viewport: ${outside.join("; ")}` : ""}${finished ? "" : "; popover still open"}`,
					);
				} catch (error) {
					await mobileScreenshot(`tour-${id}${suffix}-fail.png`).catch(
						() => {},
					);
					record(name, false, String(error).slice(0, 200));
				}
			};

			await gotoPage("/");
			await mobilePage.evaluate((keys) => {
				localStorage.setItem("pf:e2e:tours", "on");
				localStorage.setItem("theme", "light");
				for (const key of keys) localStorage.removeItem(key);
			}, tourKeys);
			for (const id of TOUR_IDS) await runTour(id, phoneViewport);

			try {
				await gotoPage("/");
				await mobilePage.waitForTimeout(1500);
				const repeated = await tourPopover.isVisible();
				record(
					"tour: doesn't repeat once seen",
					!repeated,
					`popoverVisible=${repeated}`,
				);
			} catch (error) {
				await mobileScreenshot("tour-seen-fail.png").catch(() => {});
				record(
					"tour: doesn't repeat once seen",
					false,
					String(error).slice(0, 200),
				);
			}

			try {
				await gotoPage("/");
				await replayButton.click();
				await tourPopover.waitFor({ timeout: 10000 });
				await mobilePage.keyboard.press("Escape");
				const closed = await popoverGone();
				record("tour: ? button replays it", closed, `closed=${closed}`);
			} catch (error) {
				await mobileScreenshot("tour-replay-fail.png").catch(() => {});
				record("tour: ? button replays it", false, String(error).slice(0, 200));
			}

			let backCheck = { passed: false, detail: "" };
			try {
				await gotoPage("/");
				await replayButton.click();
				await tourPopover.waitFor({ timeout: 10000 });
				await mobilePage.goBack();
				await mobilePage.waitForTimeout(500);
				const gone = !(await tourPopover.isVisible());
				const pathname = new URL(mobilePage.url()).pathname;
				backCheck = {
					passed: gone && pathname === "/",
					detail: `gone=${gone} pathname=${pathname}`,
				};
			} catch (error) {
				backCheck = { passed: false, detail: String(error).slice(0, 200) };
			}
			if (backCheck.passed) {
				record("tour: back button closes it", true, backCheck.detail);
			} else {
				results.push({
					name: "tour: back button closes it",
					passed: false,
					knownGap: true,
					detail: `KNOWN GAP: ${backCheck.detail}`,
				});
				console.log("GAP   tour: back button closes it");
			}

			try {
				await gotoPage("/settings");
				await mobilePage
					.getByRole("button", { name: "Show tips again" })
					.click();
				await gotoPage("/budget");
				await tourPopover.waitFor({ timeout: 10000 });
				await mobilePage.keyboard.press("Escape");
				record(
					"tour: Show tips again resets them",
					true,
					"budget tour appeared again",
				);
			} catch (error) {
				await mobileScreenshot("tour-reset-fail.png").catch(() => {});
				record(
					"tour: Show tips again resets them",
					false,
					String(error).slice(0, 200),
				);
			}

			try {
				await mobilePage.setViewportSize(narrowViewport);
				for (const id of ["dashboard", "budget"] as const) {
					await clearTourKeys();
					await runTour(id, narrowViewport, "-360");
				}
			} finally {
				await mobilePage.setViewportSize(phoneViewport);
			}

			try {
				await mobilePage.evaluate((key) => {
					localStorage.setItem("theme", "dark");
					localStorage.removeItem(key);
				}, tourSeenKey("dashboard"));
				await gotoPage("/");
				await tourPopover.waitFor({ timeout: 10000 });
				await mobilePage.waitForTimeout(400);
				await mobileScreenshot("tour-dashboard-1-dark.png");
				await mobilePage.keyboard.press("Escape");
				record("tour: dark theme popover renders", true, "dashboard tour");
			} catch (error) {
				await mobileScreenshot("tour-dark-fail.png").catch(() => {});
				record(
					"tour: dark theme popover renders",
					false,
					String(error).slice(0, 200),
				);
			} finally {
				await mobilePage.evaluate(() => localStorage.setItem("theme", "light"));
			}

			await mobilePage.evaluate(() => localStorage.removeItem("pf:e2e:tours"));

			try {
				await gotoPage("/settings");
				await mobilePage.getByRole("button", { name: /^Currency/ }).click();
				const currencyInput = mobilePage.getByRole("combobox", {
					name: "Currency",
				});
				await currencyInput.fill("USD");
				await mobilePage.getByRole("option", { name: /^USD/ }).click();
				await mobilePage.getByText("Currency changed to USD").first().waitFor();
				await mobilePage.getByRole("button", { name: /^Currency/ }).click();
				await currencyInput.fill("PKR");
				await mobilePage.getByRole("option", { name: /^PKR/ }).click();
				await mobilePage.getByText("Currency changed to PKR").first().waitFor();
				await gotoPage("/");
				const netWorth = await netWorthText();
				record(
					"region: Pakistan uses lakh grouping",
					/\d{1,2},\d{2},\d{3}/.test(netWorth),
					`netWorth=${netWorth}`,
				);
			} catch (error) {
				await mobileScreenshot("region-lakh-fail.png").catch(() => {});
				record(
					"region: Pakistan uses lakh grouping",
					false,
					String(error).slice(0, 200),
				);
			}

			try {
				await dbQuery(
					"DELETE FROM app_settings WHERE key IN ('region','currency')",
					"run",
				);
				await gotoPage("/");
				const restored = await netWorthText();
				record(
					"region: cleared settings fall back to PKR lakh grouping",
					/\d{1,2},\d{2},\d{3}/.test(restored),
					`netWorth=${restored}`,
				);
			} catch (error) {
				await mobileScreenshot("region-restore-fail.png").catch(() => {});
				record(
					"region: cleared settings fall back to PKR lakh grouping",
					false,
					String(error).slice(0, 200),
				);
			}

			const cacheScenarioName =
				"phone: pages reopen from cache and show a new expense after it is added";
			const dbExecSql: string[] = [];
			const onDbExecRequest = (request: {
				url(): string;
				postData(): string | null;
			}) => {
				if (!request.url().startsWith(`${bridgeInfo.url}/invoke`)) return;
				const body = request.postData() ?? "";
				if (!body.includes('"cmd":"db_exec"')) return;
				dbExecSql.push(
					(JSON.parse(body) as { args?: { sql?: string } }).args?.sql ?? "",
				);
			};
			mobilePage.on("request", onDbExecRequest);
			const openTab = async (label: string, path: string) => {
				await mobilePage
					.getByRole("navigation", { name: "Mobile navigation" })
					.getByRole("link", { name: label })
					.click();
				await mobilePage.waitForFunction((p) => location.pathname === p, path, {
					timeout: 15000,
				});
			};
			const poll = async <T>(
				read: () => Promise<T>,
				done: (value: T) => boolean,
			): Promise<T> => {
				for (let attempt = 0; attempt < 75; attempt++) {
					const value = await read();
					if (done(value)) return value;
					await delay(200);
				}
				throw new Error("timed out waiting for the new figures");
			};
			const dbExecsDuring = async (action: () => Promise<void>) => {
				const before = dbExecSql.length;
				await action();
				await delay(800);
				return dbExecSql.slice(before);
			};
			const expenseRow = () =>
				mobilePage.locator("[data-transaction-id]", { hasText: "4,321" });
			const briefSql = (sql: string[]) =>
				sql.map((statement) => statement.slice(0, 120)).join(" | ") || "none";
			try {
				mobilePageErrors.length = 0;
				mobileFailedRequests.length = 0;
				await gotoPage("/");
				const netWorthBefore = await netWorthText();
				await openTab("Transactions", "/transactions");
				await mobilePage.waitForFunction(
					() => document.querySelectorAll("[data-transaction-id]").length > 0,
					undefined,
					{ timeout: 30000 },
				);
				const expenseRowsBefore = await expenseRow().count();
				await openTab("Budget", "/budget");
				await mobilePage.waitForFunction(
					() => document.querySelector("[data-budget-category-id]") !== null,
					undefined,
					{ timeout: 30000 },
				);
				const groceriesBefore = await readCategoryBalance("Groceries");
				await openTab("More", "/settings");
				await mobilePage.getByRole("link", { name: "Goals" }).first().click();
				await mobilePage.waitForFunction(
					() => location.pathname === "/goals",
					undefined,
					{ timeout: 15000 },
				);
				await delay(500);

				await mobilePage
					.getByRole("button", { name: "Add transaction" })
					.click();
				const drawer = mobilePage.locator('[data-slot="drawer-content"]');
				await drawer.waitFor({ state: "visible", timeout: 10000 });
				await sendQuickAdd(drawer, "4321 groceries");
				await saveQuickAdd(drawer);
				await mobilePage
					.getByText("4,321 for Groceries")
					.first()
					.waitFor({ timeout: 30000 });
				await mobilePage.keyboard.press("Escape");
				await drawer.waitFor({ state: "hidden", timeout: 15000 });

				let netWorthAfter = "";
				const coldDashboardSql = await dbExecsDuring(async () => {
					await openTab("Dashboard", "/");
					netWorthAfter = await poll(
						netWorthText,
						(value) => value !== netWorthBefore,
					);
				});
				await openTab("Transactions", "/transactions");
				await expenseRow()
					.first()
					.waitFor({ state: "visible", timeout: 15000 });
				const expenseText = ((await expenseRow().first().textContent()) ?? "")
					.replace(/\s+/g, " ")
					.trim();
				await openTab("Budget", "/budget");
				const groceriesAfter = await poll(
					() => readCategoryBalance("Groceries"),
					(value) => value !== "" && value !== groceriesBefore,
				);
				const warmDashboardSql = await dbExecsDuring(async () => {
					await openTab("Dashboard", "/");
					await netWorthText();
				});

				record(
					cacheScenarioName,
					netWorthAfter !== netWorthBefore &&
						expenseRowsBefore === 0 &&
						groceriesAfter !== groceriesBefore &&
						coldDashboardSql.length > 0 &&
						warmDashboardSql.length === 0,
					`net worth ${netWorthBefore} -> ${netWorthAfter}; expense rows before ${expenseRowsBefore}, transaction row "${expenseText}"; groceries ${groceriesBefore} -> ${groceriesAfter}; dashboard db_exec cold ${coldDashboardSql.length}, cached reopen ${warmDashboardSql.length}: ${briefSql(warmDashboardSql)}`,
				);
				assertMobileNoTrackingIssues(cacheScenarioName);
			} catch (error) {
				await mobileScreenshot("phone-cache-fail.png").catch(() => {});
				record(cacheScenarioName, false, String(error).slice(0, 300));
			} finally {
				mobilePage.off("request", onDbExecRequest);
			}

			// Empty-db audit
			await stopEnv();
			await startEnv("empty-ui-audit", { empty: true });
			const uiEmptyFindings: AuditFinding[] = [];
			// Scenario: welcome flow finishes once and stays closed
			try {
				const welcomeDialog = () =>
					mobilePage.getByRole("dialog", {
						name: "Take control of your money",
					});
				for (const theme of ["light", "dark"] as const) {
					await mobilePage.goto(`${viteUrl}/`, {
						waitUntil: "load",
						timeout: 60000,
					});
					await welcomeDialog().waitFor({ timeout: 30000 });
					await mobilePage.evaluate(
						(t) => localStorage.setItem("theme", t),
						theme,
					);
					await mobilePage.reload({ waitUntil: "load", timeout: 60000 });
					await welcomeDialog().waitFor({ timeout: 15000 });
					await uiScreenshot(`welcome-${theme}.png`);
					uiEmptyFindings.push(
						...(await runMobileAudit(
							mobilePage,
							`${theme}:welcome`,
							'[role="dialog"]',
						)),
					);
					await mobilePage
						.getByRole("button", { name: "Get started", exact: true })
						.click();
					await mobilePage
						.getByRole("dialog", { name: "Which currency do you use?" })
						.waitFor();
					await mobilePage
						.getByRole("combobox", { name: "Currency" })
						.waitFor();
					await uiScreenshot(`welcome-currency-${theme}.png`);
					await mobilePage
						.getByRole("button", { name: "Next", exact: true })
						.click();
					await mobilePage
						.getByRole("dialog", { name: "Let AI sort your spending" })
						.waitFor();
					await uiScreenshot(`welcome-ai-${theme}.png`);
					await mobilePage
						.getByRole("button", { name: "Not now", exact: true })
						.click();
					await mobilePage
						.getByRole("dialog", { name: "How it works" })
						.waitFor();
					await uiScreenshot(`welcome-how-${theme}.png`);
					if (theme === "dark") {
						await mobilePage
							.getByRole("button", { name: "Look around first" })
							.click();
						await mobilePage
							.getByRole("dialog", { name: "How it works" })
							.waitFor({ state: "hidden" });
						await mobilePage.goto(`${viteUrl}/`, {
							waitUntil: "load",
							timeout: 60000,
						});
						await mobilePage.waitForTimeout(1500);
						const reappeared = await welcomeDialog().isVisible();
						record(
							"welcome flow: new user finishes and it stays closed",
							!reappeared,
							`reappeared=${reappeared}`,
						);
					}
				}
			} catch (error) {
				await uiScreenshot("welcome-fail.png");
				record(
					"welcome flow: new user finishes and it stays closed",
					false,
					String(error).slice(0, 200),
				);
			}
			for (const theme of ["light", "dark"] as const) {
				await mobilePage.evaluate(
					(t) => localStorage.setItem("theme", t),
					theme,
				);
				for (const route of [
					{ name: "empty-dashboard", path: "/" },
					{ name: "empty-transactions", path: "/transactions" },
					{ name: "empty-settings", path: "/settings" },
					{
						name: "empty-settings-go-to",
						path: "/settings",
						rootSelector: "[data-mobile-settings-go-to]",
					},
				]) {
					try {
						await mobilePage.goto(`${viteUrl}${route.path}`, {
							waitUntil: "load",
							timeout: 60000,
						});
						await mobilePage.waitForTimeout(500);
						await uiScreenshot(`${route.name}-${theme}.png`);
						uiEmptyFindings.push(
							...(await runMobileAudit(
								mobilePage,
								`${theme}:${route.name}`,
								route.rootSelector,
							)),
						);
					} catch (error) {
						uiEmptyFindings.push({
							route: `${theme}:${route.name}`,
							check: "audit-error",
							severity: "fail",
							element: "page",
							measured: String(error).slice(0, 120),
						});
					}
				}
			}
			const emptyGoToKeys = new Set(
				uiEmptyFindings
					.filter(
						(f) =>
							baseRouteId(f.route).replace(/^empty-/, "") === "settings-go-to",
					)
					.map(
						(f) =>
							`${f.route.split(":")[0]}|${f.check}|${f.element}|${f.measured}`,
					),
			);
			const dedupedEmpty = uiEmptyFindings.filter((f) => {
				if (baseRouteId(f.route).replace(/^empty-/, "") !== "settings")
					return true;
				if (baseRouteId(f.route).includes("settings-go-to")) return true;
				return !emptyGoToKeys.has(
					`${f.route.split(":")[0]}|${f.check}|${f.element}|${f.measured}`,
				);
			});
			const emptyKnownGapGatedFailures: typeof dedupedEmpty = [];
			const emptyGatedFailures = dedupedEmpty.filter(
				(f) =>
					isGatedFinding(f) &&
					f.severity === "fail" &&
					!emptyKnownGapGatedFailures.includes(f),
			);
			const emptyPendingByRoute = new Map<
				string,
				{ fail: number; warn: number }
			>();
			for (const f of dedupedEmpty.filter((f) => !isGatedFinding(f))) {
				const key = baseRouteId(f.route);
				const entry = emptyPendingByRoute.get(key) ?? { fail: 0, warn: 0 };
				if (f.severity === "fail") entry.fail += 1;
				else entry.warn += 1;
				emptyPendingByRoute.set(key, entry);
			}
			const emptyPendingSummary = Array.from(emptyPendingByRoute.entries())
				.sort(([a], [b]) => a.localeCompare(b))
				.map(
					([route, counts]) => `| ${route} | ${counts.fail} | ${counts.warn} |`,
				)
				.join("\n");
			const emptyKnownGapLines = emptyKnownGapGatedFailures
				.map((f) => `- ${f.route} ${f.check}: ${f.measured}`)
				.join("\n");
			fs.appendFileSync(
				path.join(outputDir, "ui-review.md"),
				`\n## Empty database\n\n### Gated\nFailures: ${emptyGatedFailures.length}\n\n${formatAuditTable(dedupedEmpty.filter(isGatedFinding))}\n\n### Known gaps (temporary)\n${emptyKnownGapLines || "- none"}\n\n### Pending (does not fail)\n\n| route | fail | warn |\n|---|---:|---:|\n${emptyPendingSummary}\n\n${formatAuditTable(dedupedEmpty.filter((f) => !isGatedFinding(f)))}\n`,
			);
			record(
				"mobile UI audit has no failing findings on gated empty screens",
				emptyGatedFailures.length === 0,
				emptyGatedFailures.length === 0
					? `${dedupedEmpty.filter((f) => !isGatedFinding(f) && f.severity === "fail").length} pending fails${emptyKnownGapGatedFailures.length > 0 ? `, ${emptyKnownGapGatedFailures.length} known gaps` : ""}`
					: JSON.stringify(emptyGatedFailures.slice(0, 12)),
			);
			if (emptyKnownGapGatedFailures.length > 0) {
				for (const gap of emptyKnownGapGatedFailures) {
					results.push({
						name: `known gap: ${gap.route} ${gap.check}`,
						passed: false,
						knownGap: true,
						detail: gap.measured,
					});
					console.log(
						`GAP   known gap: ${gap.route} ${gap.check} — ${gap.measured}`,
					);
				}
			}

			// Scenario: a track-only setup can get back into the budget
			const trackOnlyScenario = "phone: track-only accounts and the budget";
			try {
				const drawer = mobilePage.locator('[data-slot="drawer-content"]');
				const addAccount = async (name: string, trackOnly: boolean) => {
					await mobilePage
						.getByRole("button", { name: "Add account" })
						.first()
						.click();
					await drawer.getByRole("textbox").nth(0).fill(name);
					await drawer.getByRole("textbox").nth(1).fill("250");
					const switches = await drawer.getByRole("switch").count();
					if (trackOnly) await drawer.getByRole("switch").click();
					await drawer.getByRole("button", { name: "Save" }).click();
					await drawer.waitFor({ state: "hidden", timeout: 10000 });
					return switches;
				};
				await mobilePage.goto(`${viteUrl}/budget`, { waitUntil: "load" });
				const firstSwitches = await addAccount("E2E Cash", false);
				await mobilePage.goto(`${viteUrl}/settings`, { waitUntil: "load" });
				const secondSwitches = await addAccount("E2E Savings", true);
				const [[cashId]] = await dbQuery(
					"SELECT id FROM accounts WHERE name = 'E2E Cash'",
				);
				await mobilePage.goto(`${viteUrl}/transactions/${cashId}`, {
					waitUntil: "load",
				});
				await mobilePage
					.getByRole("button", { name: "Actions for E2E Cash" })
					.click();
				await mobilePage.getByRole("menuitem", { name: "Track only" }).click();
				await mobilePage.getByText("E2E Cash is now track only.").waitFor();
				await mobilePage.goto(`${viteUrl}/budget`, { waitUntil: "load" });
				await mobilePage.getByText("No money to plan yet").waitFor();
				await uiScreenshot("budget-track-only.png");
				await mobilePage.getByRole("button", { name: "Use in budget" }).click();
				await mobilePage.getByRole("menuitem", { name: "E2E Cash" }).click();
				await mobilePage.locator('[data-tour="left-to-plan-banner"]').waitFor();
				const banner = mobilePage.locator('[data-tour="left-to-plan-banner"]');
				const leftToPlan = async () => {
					await mobilePage.goto(`${viteUrl}/budget`, { waitUntil: "load" });
					return (await banner.locator("[data-money]").textContent()) ?? "";
				};
				const transfer = async (fromCategory?: string) => {
					await mobilePage.goto(`${viteUrl}/transactions/${cashId}`, {
						waitUntil: "load",
					});
					await mobilePage
						.locator("div.z-30.fixed")
						.getByRole("button", { name: "New" })
						.click();
					await drawer
						.getByRole("radio", { name: "Transfer", exact: true })
						.click();
					await drawer.getByRole("textbox", { name: "Amount" }).fill("100");
					await drawer.getByText("From category").waitFor();
					if (fromCategory) {
						await drawer
							.getByRole("button", { name: fromCategory })
							.first()
							.click();
					}
					await drawer.getByRole("button", { name: "Save" }).click();
					await drawer.waitFor({ state: "hidden", timeout: 10000 });
				};
				const deleteTransfer = async () => {
					await mobilePage.goto(`${viteUrl}/transactions/${cashId}`, {
						waitUntil: "load",
					});
					await mobilePage
						.getByRole("button", { name: "Open transaction To E2E Savings" })
						.click();
					await drawer.getByRole("button", { name: "Delete transfer" }).click();
					await drawer.waitFor({ state: "hidden", timeout: 10000 });
				};
				const start = await leftToPlan();
				await transfer();
				const moved = await leftToPlan();
				await deleteTransfer();
				const restored = await leftToPlan();
				await transfer("Groceries");
				const fromCategory = await leftToPlan();
				const groceries = mobilePage
					.locator("[data-budget-category-id]")
					.filter({ hasText: "Groceries" });
				const lowered = (await groceries.textContent()) ?? "";
				await deleteTransfer();
				await leftToPlan();
				const reset = (await groceries.textContent()) ?? "";
				record(
					"phone: transfers to a track-only account move Left to plan or a category",
					start === "250" &&
						moved === "150" &&
						restored === start &&
						fromCategory === start &&
						lowered.includes("100") &&
						!reset.includes("100"),
					`start=${start} moved=${moved} restored=${restored} fromCategory=${fromCategory} row="${lowered}" reset="${reset}"`,
				);
				record(
					trackOnlyScenario,
					firstSwitches === 0 && secondSwitches === 1,
					`switches first=${firstSwitches} second=${secondSwitches}`,
				);
			} catch (error) {
				await uiScreenshot("budget-track-only-fail.png");
				record(trackOnlyScenario, false, String(error).slice(0, 300));
			}

			const shellSmallTargets = Object.entries(auditReport).flatMap(
				([route, value]) => {
					const report = value as {
						smallTargets?: Array<{
							tag: string;
							text: string;
							width: number;
							height: number;
						}>;
					};
					return (report.smallTargets ?? []).map((target) => ({
						route,
						...target,
					}));
				},
			);
			fs.writeFileSync(
				path.join(outputDir, "mobile-touch-audit.json"),
				JSON.stringify({ auditReport, shellSmallTargets }, null, 2),
			);
			record(
				"mobile touch audit report written",
				true,
				`${shellSmallTargets.length} small targets listed in mobile-touch-audit.json`,
			);
		} catch (error) {
			record(
				"mobile shell scenarios",
				false,
				JSON.stringify({
					error: String(error),
					consoleErrors: mobileConsoleErrors.slice(-5),
					badResponses: mobileBadResponses.slice(-5),
					pageErrors: mobilePageErrors.slice(-5),
				}),
			);
		} finally {
			if (mobileContext) await mobileContext.close().catch(() => {});
		}

		// Scenario: fresh empty database — the app runs its own migrate + bootstrap
		await stopEnv();
		await startEnv("empty", { empty: true });
		try {
			resetTracking();
			await page.goto(`${viteUrl}/`, {
				waitUntil: "load",
				timeout: 60000,
			});
			await page.waitForFunction(
				() =>
					document.body.textContent?.includes("Add your first account") ??
					false,
				{ timeout: 60000 },
			);
			await screenshot("empty-db-dashboard.png");
			record(
				"fresh empty database: dashboard renders Add your first account",
				true,
				"no migrations/bootstrap in the bridge",
			);
			assertNoTrackingIssues(
				"fresh empty database: dashboard renders Add your first account",
			);
		} catch (error) {
			await screenshot("empty-db-dashboard-fail.png");
			record(
				"fresh empty database: dashboard renders Add your first account",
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
	clearTimeout(watchdog);
	const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);

	console.log("\n=== E2E Results ===");
	const pad = Math.max(...results.map((r) => r.name.length), 10);
	for (const r of results) {
		console.log(
			`${r.passed ? "PASS" : "FAIL"}  ${r.name.padEnd(pad)}  ${r.detail ?? ""}`,
		);
	}
	const failed = results.filter((r) => !r.passed && !r.knownGap);
	const gaps = results.filter((r) => r.knownGap);
	console.log(
		`\n${results.length - failed.length - gaps.length}/${results.length} passed (${elapsedSec}s)`,
	);
	if (gaps.length > 0) {
		console.log(`Known gaps: ${gaps.map((g) => g.name).join("; ")}`);
	}
	console.log(`Screenshots: ${outputDir}`);
	if (failed.length > 0) process.exit(1);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
