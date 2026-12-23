import { describe, expect, it } from "vitest";
import {
	draftsWithout,
	pickingAfterRemoval,
	saveLabel,
	textAfterRemoval,
	textWithoutEntry,
} from "@/components/budget/quick-add-review-logic";
import type { ReviewDraft } from "@/components/budget/use-quick-add-review";

const draft = (patch: Partial<ReviewDraft> = {}): ReviewDraft => ({
	text: "250 groceries",
	amount: 25000,
	date: "2026-12-23",
	notes: "groceries",
	categoryId: "cat-1",
	categoryName: "Groceries",
	accountId: "acc-1",
	accountName: "Cash",
	error: null,
	picked: false,
	key: 1,
	...patch,
});

describe("saveLabel", () => {
	it("says what is missing on the first row when nothing can be saved", () => {
		expect(saveLabel([draft({ amount: null })], 0)).toBe("Enter an amount");
		expect(saveLabel([draft({ amount: 0 })], 0)).toBe("Enter an amount");
		expect(saveLabel([draft({ categoryId: null })], 0)).toBe("Pick a category");
		expect(saveLabel([draft({ accountId: null })], 0)).toBe(
			"Choose an account",
		);
	});

	it("says Save for one row and Save all for every row", () => {
		expect(saveLabel([draft()], 1)).toBe("Save");
		expect(saveLabel([draft(), draft({ key: 2 })], 2)).toBe("Save all 2");
	});

	it("counts savable rows out of the rows shown", () => {
		const rows = [draft(), draft({ key: 2, categoryId: null })];
		expect(saveLabel(rows, 1)).toBe("Save 1 of 2");
	});
});

describe("removing a draft", () => {
	it("keeps the other rows with their keys and amounts", () => {
		const rows = [draft({ key: 1 }), draft({ key: 2, amount: 500 })];
		expect(draftsWithout(rows, 0)).toEqual([rows[1]]);
	});

	it("moves the open category sheet to the row it was for", () => {
		expect(pickingAfterRemoval(2, 0)).toBe(1);
		expect(pickingAfterRemoval(0, 2)).toBe(0);
		expect(pickingAfterRemoval(1, 1)).toBeNull();
		expect(pickingAfterRemoval(null, 0)).toBeNull();
	});
});

describe("text after removing a typed line", () => {
	it("drops only that line", () => {
		expect(textWithoutEntry("250 groceries\n400 dining", "400 dining")).toBe(
			"250 groceries",
		);
		expect(textWithoutEntry("250 groceries\n400 dining", "250 groceries")).toBe(
			"400 dining",
		);
	});

	it("drops one entry from a line that holds several", () => {
		expect(textWithoutEntry("250 groceries; 400 dining", "400 dining")).toBe(
			"250 groceries",
		);
	});

	it("drops only the first of two identical lines", () => {
		expect(textWithoutEntry("250 tea\n250 tea", "250 tea")).toBe("250 tea");
	});

	it("keeps the typed text when nothing matches", () => {
		expect(textWithoutEntry("250 groceries", "9 nothing")).toBe(
			"250 groceries",
		);
	});
});

describe("text after removing a bank message row", () => {
	const message = "Rs. 1,234.00 sent to ZAID TRADERS. Fee: Rs. 5.00";
	const payment = draft({ text: message, bankMessage: true, notes: "ZAID" });
	const fee = draft({
		text: message,
		bankMessage: true,
		bankFee: true,
		notes: "Bank fee",
		amount: 500,
		key: 2,
	});

	it("keeps the message while another row is left", () => {
		expect(textAfterRemoval(message, fee, 1)).toBe(message);
		expect(textAfterRemoval(message, payment, 1)).toBe(message);
	});

	it("clears the message once no rows are left", () => {
		expect(textAfterRemoval(message, payment, 0)).toBe("");
	});
});
