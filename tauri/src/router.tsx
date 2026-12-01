import { createBrowserRouter } from "react-router";
import AppLayout, { loader as appLayoutLoader } from "./app-layout";
import { setRevalidator } from "./lib/revalidate";
import NotFoundPage from "./pages/not-found-page";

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

export function createAppRouter() {
	const router = createBrowserRouter([
		{
			path: "/",
			element: <AppLayout />,
			loader: appLayoutLoader,
			children: [
				{
					index: true,
					lazy: () =>
						import("./pages/dashboard-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "budget",
					lazy: () =>
						import("./pages/budget-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "transactions",
					lazy: () =>
						import("./pages/transactions-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "transactions/:accountId",
					lazy: () =>
						import("./pages/account-transactions-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "bank-transactions",
					lazy: () =>
						import("./pages/bank-transactions-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "goals",
					lazy: () =>
						import("./pages/goals-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "chat",
					lazy: () =>
						import("./pages/chat-layout-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
					children: [
						{
							index: true,
							lazy: () =>
								import("./pages/new-chat-page").then((module) => ({
									Component: module.default,
									loader: module.loader,
								})),
						},
						{
							path: ":id",
							lazy: () =>
								import("./pages/chat-page").then((module) => ({
									Component: module.default,
									loader: module.loader,
								})),
						},
					],
				},
				{
					path: "settings",
					lazy: () =>
						import("./pages/settings-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "settings/:section",
					lazy: () =>
						import("./pages/settings-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				...devRoutes,
				{ path: "*", element: <NotFoundPage /> },
			],
		},
	]);

	setRevalidator(async () => {
		await router.revalidate();
	});

	return router;
}
