import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const host = process.env.TAURI_DEV_HOST;
const repoRoot = path.resolve(import.meta.dirname, "..");
const devBridgeUrl = process.env.VITE_DEV_BRIDGE_URL;

// Android serves each file through a slow bridge, so startup code ships as one file.
export default defineConfig({
	build: {
		rolldownOptions: {
			output: {
				codeSplitting: {
					groups: [{ name: "startup", tags: ["$initial"] }],
				},
			},
		},
	},
	envPrefix: ["VITE_", "TAURI_ENV_"],
	root: import.meta.dirname,
	plugins: [
		tailwindcss(),
		react({
			babel: {
				plugins: [["babel-plugin-react-compiler", { target: "19" }]],
			},
		}),
	],
	resolve: {
		dedupe: ["react", "react-dom"],
		alias: [
			...(devBridgeUrl
				? [
						{
							find: "@tauri-apps/plugin-dialog",
							replacement: path.resolve(
								import.meta.dirname,
								"src/shims/plugin-dialog.ts",
							),
						},
						{
							find: "@tauri-apps/plugin-fs",
							replacement: path.resolve(
								import.meta.dirname,
								"src/shims/plugin-fs.ts",
							),
						},
						{
							find: "@tauri-apps/api/path",
							replacement: path.resolve(
								import.meta.dirname,
								"src/shims/api-path.ts",
							),
						},
						{
							find: "@tauri-apps/api/core",
							replacement: path.resolve(
								import.meta.dirname,
								"src/shims/tauri-core.ts",
							),
						},
						{
							find: "@tauri-apps/api/event",
							replacement: path.resolve(
								import.meta.dirname,
								"src/shims/tauri-event.ts",
							),
						},
					]
				: []),
			{
				find: /^@\/lib\/db$/,
				replacement: path.resolve(import.meta.dirname, "src/db/index.ts"),
			},
			{
				find: /^@\/components\/transactions\/import-transactions$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/import-transactions.tsx",
				),
			},
			{
				find: /^@\/components\/transactions\/use-export-transactions$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/use-export-transactions.ts",
				),
			},
			{
				find: /^@\/lib\/server-action$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/server-action.ts",
				),
			},
			{
				find: /^@\/lib\/quick-add\/pick-category$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/pick-category.ts",
				),
			},
			{
				find: /^@\/lib\/ai\/http-fetch$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/http-fetch.ts",
				),
			},
			{
				find: /^@\/lib\/secret-store$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/secret-store.ts",
				),
			},
			{
				find: /^@\/app\/actions\/bank\/mutations$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/bank-mutations.ts",
				),
			},
			{
				find: /^@\/lib\/ai\/approval-secret$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/approval-secret.ts",
				),
			},
			{
				find: /^@\/components\/chat\/chat-fetch$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/chat-fetch.ts",
				),
			},
			{
				find: /^@\/lib\/bank-ai-extractor$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/bank-ai-extractor.ts",
				),
			},
			{
				find: /^@\/lib\/mail\/imap$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/mail-imap.ts",
				),
			},
			{
				find: /^@\/lib\/mail\/sms-inbox$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/sms-inbox.ts",
				),
			},
			{
				find: /^@\/lib\/open-external$/,
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/open-external.ts",
				),
			},
			{
				find: /^@\/lib\/secrets$/,
				replacement: path.resolve(import.meta.dirname, "src/shims/secrets.ts"),
			},
			{
				find: "server-only",
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/server-only.ts",
				),
			},
			{
				find: "next/cache",
				replacement: path.resolve(import.meta.dirname, "src/shims/cache.ts"),
			},
			{
				find: "next/headers",
				replacement: path.resolve(import.meta.dirname, "src/shims/headers.ts"),
			},
			{
				find: "next/link",
				replacement: path.resolve(import.meta.dirname, "src/shims/link.tsx"),
			},
			{
				find: "next/navigation",
				replacement: path.resolve(
					import.meta.dirname,
					"src/shims/navigation.ts",
				),
			},
			{ find: "@", replacement: repoRoot },
		],
	},
	css: { postcss: { plugins: [] } },
	clearScreen: false,
	server: {
		port: 1420,
		strictPort: true,
		host: host || false,
		hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
		watch: { ignored: ["**/src-tauri/**"] },
	},
});
