import { describe, expect, it } from "vitest";
import { isWaitingForReply } from "@/components/chat/is-waiting-for-reply";
import type { CoachUIMessage } from "@/lib/ai/message-types";

type Part = CoachUIMessage["parts"][number];

const user = (text = "How am I doing this month?"): CoachUIMessage => ({
	id: "user-1",
	role: "user",
	parts: [{ type: "text", text, state: "done" }],
});

const assistant = (...parts: Part[]): CoachUIMessage => ({
	id: "assistant-1",
	role: "assistant",
	parts,
});

const text = (value: string, state: "streaming" | "done" = "done") =>
	({ type: "text", text: value, state }) as Part;

const reasoning = (value: string, state: "streaming" | "done") =>
	({ type: "reasoning", text: value, state }) as Part;

const tool = (state: string) =>
	({
		type: "tool-getBudgetMonth",
		toolCallId: "call-1",
		state,
		input: { month: "2026-11" },
		output: { month: "2026-11" },
		errorText: "failed",
	}) as unknown as Part;

const stepStart = { type: "step-start" } as Part;

describe("isWaitingForReply", () => {
	it("is not waiting when nothing is busy", () => {
		expect(isWaitingForReply(false, [user()])).toBe(false);
		expect(isWaitingForReply(false, [user(), assistant()])).toBe(false);
	});

	it("is not waiting before any message", () => {
		expect(isWaitingForReply(true, [])).toBe(false);
	});

	it("waits while the user's message is the last one", () => {
		expect(isWaitingForReply(true, [user()])).toBe(true);
	});

	it("waits when the assistant message has no parts yet", () => {
		expect(isWaitingForReply(true, [user(), assistant()])).toBe(true);
		expect(isWaitingForReply(true, [user(), assistant(stepStart)])).toBe(true);
	});

	it("waits while the last text is empty or whitespace", () => {
		expect(isWaitingForReply(true, [user(), assistant(text(""))])).toBe(true);
		expect(
			isWaitingForReply(true, [user(), assistant(text("  \n", "streaming"))]),
		).toBe(true);
	});

	it("does not wait once the last text has content, even if it is done", () => {
		expect(
			isWaitingForReply(true, [
				user(),
				assistant(text("Doing well.", "streaming")),
			]),
		).toBe(false);
		expect(
			isWaitingForReply(true, [user(), assistant(text("Doing well."))]),
		).toBe(false);
	});

	it("does not wait while reasoning with text is streaming", () => {
		expect(
			isWaitingForReply(true, [
				user(),
				assistant(reasoning("Checking the budget", "streaming")),
			]),
		).toBe(false);
	});

	it("waits on finished or empty reasoning", () => {
		expect(
			isWaitingForReply(true, [
				user(),
				assistant(reasoning("Checked the budget", "done")),
			]),
		).toBe(true);
		expect(
			isWaitingForReply(true, [user(), assistant(reasoning("", "streaming"))]),
		).toBe(true);
	});

	it("waits after a finished tool, while the model writes the next step", () => {
		for (const state of ["output-available", "output-error", "output-denied"]) {
			expect(isWaitingForReply(true, [user(), assistant(tool(state))])).toBe(
				true,
			);
		}
	});

	it("does not wait while a tool is running or waiting for approval", () => {
		for (const state of [
			"input-streaming",
			"input-available",
			"approval-requested",
			"approval-responded",
		]) {
			expect(isWaitingForReply(true, [user(), assistant(tool(state))])).toBe(
				false,
			);
		}
	});

	it("ignores step-start parts when reading the last part", () => {
		expect(
			isWaitingForReply(true, [
				user(),
				assistant(text("Looking good."), stepStart),
			]),
		).toBe(false);
		expect(
			isWaitingForReply(true, [
				user(),
				assistant(tool("output-available"), stepStart),
			]),
		).toBe(true);
	});

	it("does not wait when the last part is text, even if an earlier tool finished", () => {
		expect(
			isWaitingForReply(true, [
				user(),
				assistant(tool("output-available"), text("Left to plan is 120.")),
			]),
		).toBe(false);
	});
});
