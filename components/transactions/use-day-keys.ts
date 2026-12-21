"use client";

import { subDays } from "date-fns";
import { useState } from "react";
import { toDateKey } from "@/lib/date";

export function useDayKeys() {
	const [days] = useState(() => ({
		today: toDateKey(new Date()),
		yesterday: toDateKey(subDays(new Date(), 1)),
	}));
	return days;
}
