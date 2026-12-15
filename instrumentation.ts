export async function register() {
	if (process.env.NEXT_RUNTIME !== "nodejs") return;
	const { ensureDatabaseReady } = await import("@/lib/db/bootstrap");
	const { registerShutdownHandlers } = await import("@/lib/db/shutdown");
	const { getRegionSettings } = await import("@/lib/settings");
	const { applyMoneyLocale } = await import("@/lib/region");
	await ensureDatabaseReady();
	applyMoneyLocale((await getRegionSettings()).currency);
	registerShutdownHandlers();
}
