const TABLE_NAMES: [table: string, singular: string, plural: string][] = [
	["accounts", "account", "accounts"],
	["transactions", "transaction", "transactions"],
	["categories", "category", "categories"],
];

export function summarizeBackup(tables: { table: string; rows: number }[]) {
	const rowsByTable = new Map(tables.map((item) => [item.table, item.rows]));
	const parts = TABLE_NAMES.flatMap(([table, singular, plural]) => {
		const rows = rowsByTable.get(table) ?? 0;
		if (rows === 0) return [];
		return [
			`${rows.toLocaleString("en-US")} ${rows === 1 ? singular : plural}`,
		];
	});
	return parts.length > 0 ? parts.join(", ") : "Nothing in this backup";
}
