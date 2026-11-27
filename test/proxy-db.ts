import { sqlite } from "@/lib/db/client";
import { createProxyDriver } from "@/lib/db/proxy-core";

export { sqlite };
export * as schema from "@/lib/db/schema";

const driver = createProxyDriver(sqlite);

export const db = driver.db;
export type Executor = typeof db;
export const withTransaction = driver.withTransaction;
