import { readMigrationFiles } from "drizzle-orm/migrator";
import { describe, expect, it } from "vitest";
import { buildMigrations, loadMigrations } from "@/tauri/src/db/migrate";

describe("tauri migrations", () => {
	it("matches drizzle's Node migrator", async () => {
		const expected = readMigrationFiles({ migrationsFolder: "drizzle" });
		const actual = await loadMigrations();
		expect(actual).toEqual(expected);
	});

	it("builds the same list from plain file contents", async () => {
		const fs = await import("node:fs");
		const path = await import("node:path");
		const journal = JSON.parse(
			fs.readFileSync("drizzle/meta/_journal.json", "utf8"),
		);
		const files = Object.fromEntries(
			journal.entries.map((entry: { tag: string }) => [
				`${entry.tag}.sql`,
				fs.readFileSync(path.join("drizzle", `${entry.tag}.sql`), "utf8"),
			]),
		);
		const byPath = Object.fromEntries(
			Object.entries(files).map(([name, content]) => [
				`drizzle/${name}`,
				content,
			]),
		);
		const expected = readMigrationFiles({ migrationsFolder: "drizzle" });
		const actual = await buildMigrations(byPath, journal.entries);
		expect(actual).toEqual(expected);
	});
});
