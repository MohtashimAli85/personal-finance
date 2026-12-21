import { sql } from "drizzle-orm";
import { transactions } from "@/lib/db/schema";
import { excludeUnreviewedImports } from "@/lib/unreviewed-import";

/** An account's balance in cents: the sum of its transactions. Unreviewed
 * bank imports don't count until accepted; manual pending rows do. */
export const accountBalance = sql<number>`coalesce((
	select sum(coalesce(${transactions.deposit}, 0) - coalesce(${transactions.payment}, 0))
	from transactions
	where ${transactions.account_id} = accounts.id and ${excludeUnreviewedImports}
), 0)`.mapWith(Number);
