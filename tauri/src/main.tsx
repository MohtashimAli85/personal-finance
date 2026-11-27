import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import "./app.css";
import "./fonts.css";
import { migrate } from "./db/migrate";
import DatabaseErrorPage from "./pages/database-error-page";
import { router } from "./router";

async function start() {
	const root = createRoot(document.getElementById("root") as HTMLElement);
	try {
		await migrate();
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
