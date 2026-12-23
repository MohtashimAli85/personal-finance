"use client";

import { useState } from "react";

export function useEntryEditor() {
	const [editor, setEditor] = useState<{
		key: number | null;
		returnKey: number | null;
	}>({ key: null, returnKey: null });

	return {
		editingKey: editor.key,
		returnKey: editor.returnKey,
		openEditor: (key: number) => setEditor({ key, returnKey: key }),
		closeEditor: () => setEditor((current) => ({ ...current, key: null })),
		resetEditor: () => setEditor({ key: null, returnKey: null }),
	};
}
