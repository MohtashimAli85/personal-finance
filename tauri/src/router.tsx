import { createBrowserRouter } from "react-router";
import AppLayout from "./app-layout";
import NotFoundPage from "./pages/not-found-page";
import PlaceholderPage from "./pages/placeholder-page";

const devRoutes =
	import.meta.env.DEV || import.meta.env.TAURI_ENV_DEBUG === "true"
		? [
				{
					path: "dev/db",
					lazy: () =>
						import("./pages/db-self-test-page").then((module) => ({
							Component: module.default,
						})),
				},
				{
					path: "dev/import",
					lazy: () =>
						import("./pages/import-data-page").then((module) => ({
							Component: module.default,
						})),
				},
				{
					path: "dev/pilot",
					lazy: () =>
						import("./pages/pilot-page").then((module) => ({
							Component: module.default,
						})),
				},
			]
		: [];

export const router = createBrowserRouter([
	{
		path: "/",
		element: <AppLayout />,
		children: [
			{ index: true, element: <PlaceholderPage title="Dashboard" /> },
			{ path: "budget", element: <PlaceholderPage title="Budget" /> },
			{
				path: "transactions",
				element: <PlaceholderPage title="Transactions" />,
			},
			{
				path: "transactions/:accountId",
				element: <PlaceholderPage title="Transactions" />,
			},
			{
				path: "bank-transactions",
				element: <PlaceholderPage title="Bank transactions" />,
			},
			{ path: "goals", element: <PlaceholderPage title="Goals" /> },
			{ path: "chat", element: <PlaceholderPage title="AI Coach" /> },
			{ path: "chat/:id", element: <PlaceholderPage title="AI Coach" /> },
			{ path: "settings", element: <PlaceholderPage title="Settings" /> },
			...devRoutes,
			{ path: "*", element: <NotFoundPage /> },
		],
	},
]);
