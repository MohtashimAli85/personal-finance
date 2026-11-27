import { eq, sql } from "drizzle-orm";
import { db, type Executor } from "@/lib/db";
import { app_settings } from "@/lib/db/schema";

export async function getSetting(
	key: string,
	executor: Executor = db,
): Promise<string | null> {
	return (
		(
			await executor
				.select({ value: app_settings.value })
				.from(app_settings)
				.where(eq(app_settings.key, key))
				.get()
		)?.value ?? null
	);
}

export async function setSetting(
	key: string,
	value: string,
	executor: Executor = db,
) {
	await executor
		.insert(app_settings)
		.values({ key, value })
		.onConflictDoUpdate({
			target: app_settings.key,
			set: { value, updated_at: sql`(datetime('now'))` },
		})
		.run();
}
