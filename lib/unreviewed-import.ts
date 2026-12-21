import { sql } from "drizzle-orm";
import { transactions } from "@/lib/db/schema";

export const isUnreviewedImport = sql`(${transactions.status} = 'pending' and ${transactions.source} = 'email')`;

export const excludeUnreviewedImports = sql`not ${isUnreviewedImport}`;
