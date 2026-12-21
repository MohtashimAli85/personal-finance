import { createBrowserRouter } from "react-router";
import AppLayout, { loader as appLayoutLoader } from "./app-layout";
import { AppBootSkeleton } from "./components/skeletons/app-boot-skeleton";
import { BudgetSkeleton } from "./components/skeletons/budget-skeleton";
import { ChatConversationSkeleton } from "./components/skeletons/chat-conversation-skeleton";
import { ChatLayoutSkeleton } from "./components/skeletons/chat-layout-skeleton";
import { DashboardSkeleton } from "./components/skeletons/dashboard-skeleton";
import { GoalsSkeleton } from "./components/skeletons/goals-skeleton";
import { SettingsSkeleton } from "./components/skeletons/settings-skeleton";
import { TransactionsSkeleton } from "./components/skeletons/transactions-skeleton";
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
			HydrateFallback: AppBootSkeleton,
			children: [
				{
					index: true,
					HydrateFallback: DashboardSkeleton,
					lazy: () =>
						import("./pages/dashboard-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "budget",
					HydrateFallback: BudgetSkeleton,
					lazy: () =>
						import("./pages/budget-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "transactions",
					HydrateFallback: TransactionsSkeleton,
					lazy: () =>
						import("./pages/transactions-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "transactions/:accountId",
					HydrateFallback: TransactionsSkeleton,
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
					HydrateFallback: GoalsSkeleton,
					lazy: () =>
						import("./pages/goals-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "chat",
					HydrateFallback: ChatLayoutSkeleton,
					lazy: () =>
						import("./pages/chat-layout-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
					children: [
						{
							index: true,
							HydrateFallback: ChatConversationSkeleton,
							lazy: () =>
								import("./pages/new-chat-page").then((module) => ({
									Component: module.default,
									loader: module.loader,
								})),
						},
						{
							path: ":id",
							HydrateFallback: ChatConversationSkeleton,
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
					HydrateFallback: SettingsSkeleton,
					lazy: () =>
						import("./pages/settings-page").then((module) => ({
							Component: module.default,
							loader: module.loader,
						})),
				},
				{
					path: "settings/:section",
					HydrateFallback: SettingsSkeleton,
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
