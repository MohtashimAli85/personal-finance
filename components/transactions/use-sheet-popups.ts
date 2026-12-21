"use client";

import { useState } from "react";

export function useSheetPopups() {
	const [categoryOpen, setCategoryOpen] = useState(false);
	const [moreOpen, setMoreOpen] = useState(false);
	const [dateOpen, setDateOpen] = useState(false);
	return {
		categoryOpen,
		setCategoryOpen,
		moreOpen,
		setMoreOpen,
		dateOpen,
		setDateOpen,
	};
}

export type SheetPopups = ReturnType<typeof useSheetPopups>;
