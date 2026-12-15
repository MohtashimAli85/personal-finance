import type { ToolUIPart } from "ai";
import { formatMonthLabel } from "@/components/goals/month-label";
import type { CoachTools } from "@/lib/ai/message-types";
import { formatMoney, toCents } from "@/lib/money";

export type CoachToolPart = ToolUIPart<CoachTools>;
export type ToolInput = Record<string, unknown>;

export const amount = (value: unknown) =>
	typeof value === "number" ? formatMoney(toCents(value)) : "-";

export const monthText = (value: unknown) =>
	typeof value === "string" ? formatMonthLabel(value) : "-";
