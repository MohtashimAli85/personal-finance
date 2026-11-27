import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import "./app.css";
import "./fonts.css";
import { migrate } from "./db/migrate";
import { router } from "./router";

async function start() {
	try {
		await migrate();
	} catch (error) {
		console.error("Database migration failed", error);
	}
	createRoot(document.getElementById("root") as HTMLElement).render(
		<StrictMode>
			<RouterProvider router={router} />
		</StrictMode>,
	);
}

void start();
