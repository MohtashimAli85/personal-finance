import { invoke } from "@tauri-apps/api/core";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import "./app.css";
import "./tour.css";
import "./fonts.css";
import { bootstrapDatabase } from "@/lib/db/bootstrap-shared";
import { AppBootSkeleton } from "./components/skeletons/app-boot-skeleton";
import { migrate } from "./db/migrate";
import DatabaseErrorPage from "./pages/database-error-page";
import { createAppRouter } from "./router";

async function start() {
	const root = createRoot(document.getElementById("root") as HTMLElement);
	root.render(<AppBootSkeleton />);
	try {
		await migrate();
		await bootstrapDatabase();
		if (import.meta.env.DEV) {
			const { seedDevSampleData } = await import("./dev/seed-sample-data");
			await seedDevSampleData();
		}
		if (import.meta.env.DEV || import.meta.env.TAURI_ENV_DEBUG === "true") {
			try {
				const config = await invoke<{ import_path?: string } | null>(
					"dev_bench_config",
				);
				if (config?.import_path) {
					history.replaceState(null, "", "/dev/pilot?autorun=1");
				}
			} catch {
				// ignore
			}
		}
		const router = createAppRouter();
		root.render(
			<StrictMode>
				<RouterProvider router={router} />
			</StrictMode>,
		);
	} catch (error) {
		root.render(<DatabaseErrorPage error={error} />);
	}
}

void start();
