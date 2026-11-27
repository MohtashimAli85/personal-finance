import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const host = process.env.TAURI_DEV_HOST;
const repoRoot = path.resolve(import.meta.dirname, "..");

export default defineConfig({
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
		alias: {
			"next/link": path.resolve(import.meta.dirname, "src/shims/link.tsx"),
			"next/navigation": path.resolve(
				import.meta.dirname,
				"src/shims/navigation.ts",
			),
			"@": repoRoot,
		},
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
