import { defineConfig } from "vitest/config";

const repoRoot = import.meta.dirname;
const useProxyDriver = process.env.APP_DB_DRIVER === "proxy";

export default defineConfig({
	resolve: {
		alias: [
			...(useProxyDriver
				? [
						{
							find: /^@\/lib\/db$/,
							replacement: `${repoRoot}/test/proxy-db.ts`,
						},
					]
				: []),
			{ find: /^@\//, replacement: `${repoRoot}/` },
			{
				find: "server-only",
				replacement: `${repoRoot}/node_modules/server-only/empty.js`,
			},
		],
	},
	test: {
		environment: "node",
		include: ["**/*.test.ts"],
		setupFiles: ["./test/setup.ts"],
		exclude: ["node_modules", ".next", "dist-electron", "release"],
		// Each test file gets its own temp SQLite DB via lib/db test-utils
		// (see test/db-test-utils.ts) - no shared state, no network, no mocks
		// of the actual database layer.
		fileParallelism: true,
	},
});
