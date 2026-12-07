import fs from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { dbBackup, dbEraseAll, dbImport, dbImportPlan } from "./data-transfer";

type Args = {
	db?: string;
	port: number;
	host: string;
	seed: boolean;
	empty: boolean;
};

function parseArgs(argv: string[]): Args {
	const args: Args = {
		port: 0,
		host: "127.0.0.1",
		seed: false,
		empty: false,
	};
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--seed") args.seed = true;
		else if (arg === "--empty") args.empty = true;
		else if (arg === "--db") args.db = argv[++i];
		else if (arg === "--port") args.port = Number(argv[++i]);
		else if (arg === "--host") args.host = argv[++i] ?? args.host;
	}
	return args;
}

function ensureDbPath(args: Args) {
	if (args.db) return path.resolve(args.db);
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-dev-bridge-"));
	return path.join(dir, "finance.sqlite");
}

function isFresh(dbPath: string) {
	if (!fs.existsSync(dbPath)) return true;
	const sqlite = new Database(dbPath, { readonly: true });
	try {
		const row = sqlite
			.prepare(
				"SELECT name FROM sqlite_master WHERE type='table' AND name='__drizzle_migrations'",
			)
			.get();
		return !row;
	} finally {
		sqlite.close();
	}
}

function runMigrations(dbPath: string) {
	const sqlite = new Database(dbPath);
	sqlite.pragma("journal_mode = WAL");
	sqlite.pragma("foreign_keys = ON");
	const db = drizzle(sqlite);
	migrate(db, { migrationsFolder: path.resolve("drizzle") });
	sqlite.close();
}

async function seedDatabase() {
	const { seedDevBridgeFixture } = await import("./seed");
	await seedDevBridgeFixture();
}

function isValidSecretName(name: unknown): name is string {
	return typeof name === "string" && /^[a-z][a-z0-9_]{1,63}$/.test(name);
}

async function main() {
	const args = parseArgs(process.argv.slice(2));
	const dbPath = ensureDbPath(args);
	process.env.PF_DEV_BRIDGE_DB = dbPath;

	const fresh = isFresh(dbPath);
	if (args.empty) {
		fs.mkdirSync(path.dirname(dbPath), { recursive: true });
		if (!fs.existsSync(dbPath)) fs.writeFileSync(dbPath, "");
	} else if (fresh) {
		fs.mkdirSync(path.dirname(dbPath), { recursive: true });
		runMigrations(dbPath);
	}

	const { bootstrapDatabase } = await import("@/lib/db/bootstrap-shared");
	const {
		dbBegin,
		dbCommit,
		dbExecute,
		dbRollback,
		dbStatus,
		dbIsIdle,
		sqlite,
	} = await import("./db");

	if (fresh && !args.empty) {
		await bootstrapDatabase();
	}

	if (args.seed && !args.empty) {
		await seedDatabase();
	}

	const secrets = new Map<string, string>();
	const llmModel = {
		id: "qwen2.5-0.5b-instruct-q4_k_m",
		name: "Qwen2.5 0.5B Instruct Q4_K_M",
		fileName: "qwen2.5-0.5b-instruct-q4_k_m.gguf",
		sizeBytes: 491_400_032,
	};
	type LlmModelState =
		| { status: "not_downloaded" }
		| {
				status: "downloading";
				bytesDownloaded: number;
				totalBytes: number;
		  }
		| { status: "ready" }
		| { status: "loaded" };
	let llmState: LlmModelState = { status: "not_downloaded" };
	let llmCancel = false;
	let llmDownloadPromise: Promise<void> | null = null;

	const llmStatus = () => ({
		models: [{ ...llmModel, state: llmState }],
	});

	const runLlmDownload = async () => {
		llmCancel = false;
		const total = llmModel.sizeBytes;
		const steps = 20;
		for (let i = 1; i <= steps; i++) {
			if (llmCancel) {
				llmState = { status: "not_downloaded" };
				return;
			}
			llmState = {
				status: "downloading",
				bytesDownloaded: Math.round((total * i) / steps),
				totalBytes: total,
			};
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		llmState = { status: "ready" };
	};

	const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-bridge-cache-"));

	const server = createServer(async (req, res) => {
		res.setHeader("Access-Control-Allow-Origin", "*");
		res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
		res.setHeader("Access-Control-Allow-Headers", "Content-Type");
		if (req.method === "OPTIONS") {
			res.statusCode = 204;
			res.end();
			return;
		}
		if (req.method !== "POST" || req.url !== "/invoke") {
			res.statusCode = 404;
			res.end("not found");
			return;
		}
		try {
			const body = await new Promise<string>((resolve, reject) => {
				let data = "";
				req.on("data", (chunk) => {
					data += chunk;
				});
				req.on("end", () => resolve(data));
				req.on("error", reject);
			});
			const { cmd, args: cmdArgs } = JSON.parse(body) as {
				cmd: string;
				args?: Record<string, unknown>;
			};
			let result: unknown;
			if (cmd === "db_begin" && !dbIsIdle()) {
				res.statusCode = 200;
				res.setHeader("Content-Type", "application/json");
				res.end(JSON.stringify({ ok: true, waiting: true }));
				return;
			}
			if (cmd === "db_exec" && cmdArgs?.txId === undefined && !dbIsIdle()) {
				res.statusCode = 200;
				res.setHeader("Content-Type", "application/json");
				res.end(JSON.stringify({ ok: true, waiting: true }));
				return;
			}
			switch (cmd) {
				case "db_begin":
					result = await dbBegin();
					break;
				case "db_exec":
					result = await dbExecute(
						cmdArgs?.sql as string,
						(cmdArgs?.params as unknown[]) ?? [],
						cmdArgs?.method as "run" | "all" | "get" | "values",
						cmdArgs?.txId as number | undefined,
					);
					break;
				case "db_commit":
					dbCommit(cmdArgs?.txId as number);
					result = null;
					break;
				case "db_rollback":
					dbRollback(cmdArgs?.txId as number);
					result = null;
					break;
				case "db_status":
					result = dbStatus();
					break;
				case "db_import_plan":
					result = dbImportPlan(sqlite, String(cmdArgs?.sourcePath ?? ""));
					break;
				case "db_import":
					result = dbImport(
						sqlite,
						String(cmdArgs?.sourcePath ?? ""),
						Boolean(cmdArgs?.replace),
					);
					break;
				case "db_backup":
					await dbBackup(
						sqlite,
						String(cmdArgs?.destPath ?? ""),
						String(cmdArgs?.passphrase ?? ""),
						dbPath,
					);
					result = null;
					break;
				case "db_restore_plan":
					result = dbImportPlan(
						sqlite,
						String(cmdArgs?.sourcePath ?? ""),
						true,
						String(cmdArgs?.passphrase ?? ""),
					);
					break;
				case "db_restore":
					result = dbImport(
						sqlite,
						String(cmdArgs?.sourcePath ?? ""),
						true,
						true,
						String(cmdArgs?.passphrase ?? ""),
					);
					break;
				case "db_erase_all":
					dbEraseAll(sqlite, String(cmdArgs?.confirm ?? ""));
					result = null;
					break;
				case "pf_app_cache_dir":
					result = cacheDir;
					break;
				case "pf_fs_read_file": {
					const data = fs.readFileSync(String(cmdArgs?.path ?? ""));
					result = Array.from(data);
					break;
				}
				case "pf_fs_read_text_file":
					result = fs.readFileSync(String(cmdArgs?.path ?? ""), "utf8");
					break;
				case "pf_fs_write_file":
					fs.mkdirSync(path.dirname(String(cmdArgs?.path ?? "")), {
						recursive: true,
					});
					fs.writeFileSync(
						String(cmdArgs?.path ?? ""),
						Buffer.from((cmdArgs?.data as number[]) ?? []),
					);
					result = null;
					break;
				case "pf_fs_write_text_file":
					fs.mkdirSync(path.dirname(String(cmdArgs?.path ?? "")), {
						recursive: true,
					});
					fs.writeFileSync(
						String(cmdArgs?.path ?? ""),
						String(cmdArgs?.content ?? ""),
						"utf8",
					);
					result = null;
					break;
				case "pf_fs_copy_file":
					fs.mkdirSync(path.dirname(String(cmdArgs?.toPath ?? "")), {
						recursive: true,
					});
					fs.copyFileSync(
						String(cmdArgs?.fromPath ?? ""),
						String(cmdArgs?.toPath ?? ""),
					);
					result = null;
					break;
				case "pf_fs_remove":
					fs.rmSync(String(cmdArgs?.path ?? ""), {
						recursive: true,
						force: true,
					});
					result = null;
					break;
				case "pf_fs_mkdir":
					fs.mkdirSync(String(cmdArgs?.path ?? ""), {
						recursive: Boolean(cmdArgs?.recursive),
					});
					result = null;
					break;
				case "pf_fs_exists":
					result = fs.existsSync(String(cmdArgs?.path ?? ""));
					break;
				case "pf_fs_stat": {
					const stat = fs.statSync(String(cmdArgs?.path ?? ""));
					result = {
						size: stat.size,
						isFile: stat.isFile(),
						isDirectory: stat.isDirectory(),
					};
					break;
				}
				case "pf_fs_read_dir":
					result = fs
						.readdirSync(String(cmdArgs?.path ?? ""))
						.map((name) => ({ name }));
					break;
				case "pf_fs_rename":
					fs.renameSync(
						String(cmdArgs?.oldPath ?? ""),
						String(cmdArgs?.newPath ?? ""),
					);
					result = null;
					break;
				case "pf_fs_truncate":
					fs.truncateSync(
						String(cmdArgs?.path ?? ""),
						Number(cmdArgs?.len ?? 0),
					);
					result = null;
					break;
				case "pf_fs_size":
					result = fs.statSync(String(cmdArgs?.path ?? "")).size;
					break;
				case "pf_app_data_dir":
					result = path.dirname(dbPath);
					break;
				case "pf_default_save_path":
					result = path.join(
						cacheDir,
						String(cmdArgs?.suggestedName ?? "untitled"),
					);
					break;
				case "secret_get": {
					const name = cmdArgs?.name;
					if (!isValidSecretName(name)) {
						throw new Error("secret name is invalid");
					}
					result = secrets.get(name) ?? null;
					break;
				}
				case "secret_set": {
					const name = cmdArgs?.name;
					const value = cmdArgs?.value;
					if (!isValidSecretName(name)) {
						throw new Error("secret name is invalid");
					}
					if (typeof value !== "string" || value.length > 8192) {
						throw new Error("secret value is invalid");
					}
					secrets.set(name, value);
					result = null;
					break;
				}
				case "secret_delete": {
					const name = cmdArgs?.name;
					if (!isValidSecretName(name)) {
						throw new Error("secret name is invalid");
					}
					secrets.delete(name);
					result = null;
					break;
				}
				case "mail_test_connection": {
					const _email = String(cmdArgs?.email ?? "");
					void _email;
					const appPassword = String(cmdArgs?.appPassword ?? "").replace(
						/\s/g,
						"",
					);
					if (
						appPassword.toLowerCase() === "badpassword" ||
						appPassword.toLowerCase() === "wrongpassword" ||
						appPassword.toLowerCase() === "badpass" ||
						appPassword.length < 8
					) {
						throw new Error(
							"auth: Gmail rejected the email or app password. Check them, or create a new app password.",
						);
					}
					result = null;
					break;
				}
				case "mail_fetch": {
					const email = String(cmdArgs?.email ?? "");
					const appPassword = String(cmdArgs?.appPassword ?? "").replace(
						/\s/g,
						"",
					);
					if (
						appPassword.toLowerCase() === "badpassword" ||
						appPassword.toLowerCase() === "wrongpassword" ||
						appPassword.toLowerCase() === "badpass"
					) {
						throw new Error(
							"auth: Gmail rejected the email or app password. Check them, or create a new app password.",
						);
					}
					// Return fixture raw emails matching seed sender configs
					const fixtures = [
						{
							from: "HBL Alerts <alerts@hbl.example>",
							subject: "Transaction alert",
							messageId: "<fixture-mail-1@example>",
							date: "Wed, 10 Sep 2026 12:00:00 +0500",
							body: "Dear Customer, your account has been debited with PKR 1,250.00. Merchant Name: CARREFOUR MALL Transaction Date: 10-Sep-2026 Available Balance: PKR 45,000.00",
						},
						{
							from: "HBL Alerts <alerts@hbl.example>",
							subject: "Transaction alert",
							messageId: "<fixture-mail-2@example>",
							date: "Thu, 12 Sep 2026 12:00:00 +0500",
							body: "Dear Customer, PKR 640.00 sent from your account xxx1234 with the following details: Beneficiary Account Title: : K.SPORTS Branch : MAIN BR Transaction Date : 13-Sep-2026 Transaction Time : 17:47",
						},
					];
					const rawMessages = fixtures.map((fixture, idx) => {
						const raw =
							`From: ${fixture.from}\r\n` +
							`To: ${email || "you@example.com"}\r\n` +
							`Subject: ${fixture.subject}\r\n` +
							`Date: ${fixture.date}\r\n` +
							`Message-ID: ${fixture.messageId}\r\n` +
							`Content-Type: text/plain; charset=utf-8\r\n` +
							`\r\n` +
							fixture.body;
						const rawBase64 = Buffer.from(raw, "utf8").toString("base64");
						const internalDate = Date.parse(fixture.date);
						const gmailMsgId = BigInt("1000000000000000000") + BigInt(idx + 1);
						return {
							uid: idx + 1,
							internalDate: Number.isFinite(internalDate) ? internalDate : null,
							messageId: fixture.messageId,
							gmailMessageId: gmailMsgId.toString(),
							rawBase64,
						};
					});
					result = rawMessages;
					break;
				}
				case "mail_sender_candidates": {
					result = [
						{ name: "HBL Alerts", address: "alerts@hbl.example" },
						{ name: "HBL Alerts", address: "alerts@hbl.example" },
						{ name: "Meezan Bank", address: "noreply@meezan.example" },
					];
					break;
				}
				case "llm_status":
					result = llmStatus();
					break;
				case "llm_download": {
					const modelId = cmdArgs?.modelId;
					if (modelId !== llmModel.id) throw new Error("unknown model");
					if (llmState.status === "ready" || llmState.status === "loaded") {
						result = { ...llmModel, state: llmState };
						break;
					}
					if (!llmDownloadPromise) {
						llmDownloadPromise = runLlmDownload().finally(() => {
							llmDownloadPromise = null;
						});
					}
					await llmDownloadPromise;
					result = { ...llmModel, state: llmState };
					break;
				}
				case "llm_cancel_download": {
					const modelId = cmdArgs?.modelId;
					if (modelId !== llmModel.id) throw new Error("unknown model");
					llmCancel = true;
					if (llmDownloadPromise) await llmDownloadPromise;
					result = { ...llmModel, state: llmState };
					break;
				}
				case "llm_delete": {
					const modelId = cmdArgs?.modelId;
					if (modelId !== llmModel.id) throw new Error("unknown model");
					if (llmState.status === "downloading") {
						throw new Error("model download is in progress");
					}
					llmState = { status: "not_downloaded" };
					result = { ...llmModel, state: llmState };
					break;
				}
				case "llm_unload": {
					const modelId = cmdArgs?.modelId;
					if (modelId !== llmModel.id) throw new Error("unknown model");
					if (llmState.status === "loaded") {
						llmState = { status: "ready" };
					}
					result = { ...llmModel, state: llmState };
					break;
				}
				case "llm_complete_json": {
					const modelId = cmdArgs?.modelId;
					if (modelId !== llmModel.id) throw new Error("unknown model");
					if (llmState.status === "not_downloaded") {
						throw new Error("model not downloaded");
					}
					if (llmState.status === "downloading") {
						throw new Error("model download is in progress");
					}
					llmState = { status: "loaded" };
					const prompt = String(cmdArgs?.prompt ?? "");
					const schema = cmdArgs?.schema as {
						properties?: { category?: { enum?: string[] } };
					};
					const names = schema?.properties?.category?.enum ?? [];
					const picked =
						names.find((name) =>
							prompt.toLowerCase().includes(name.toLowerCase()),
						) ?? names[0];
					result = JSON.stringify({ category: picked });
					break;
				}
				default:
					res.statusCode = 400;
					res.setHeader("Content-Type", "application/json");
					res.end(JSON.stringify({ error: `unknown command: ${cmd}` }));
					return;
			}
			res.statusCode = 200;
			res.setHeader("Content-Type", "application/json");
			res.end(JSON.stringify({ ok: true, result }));
		} catch (error) {
			res.statusCode = 500;
			res.setHeader("Content-Type", "application/json");
			const message = error instanceof Error ? error.message : String(error);
			res.end(JSON.stringify({ ok: false, error: message }));
		}
	});

	await new Promise<void>((resolve) => {
		server.listen(args.port, args.host, () => resolve());
	});
	const address = server.address();
	const port =
		typeof address === "object" && address ? address.port : args.port;
	console.log(`DEV_BRIDGE_URL=http://127.0.0.1:${port}`);
	console.log(`DEV_BRIDGE_DB=${dbPath}`);

	const close = () => {
		server.close();
		try {
			sqlite.close();
		} catch {}
		process.exit(0);
	};
	process.on("SIGTERM", close);
	process.on("SIGINT", close);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
