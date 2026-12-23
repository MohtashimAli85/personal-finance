import { describe, expect, it } from "vitest";
import {
	draftName,
	draftsWithout,
	incomeAfterPick,
	paymentCount,
	pickingAfterRemoval,
	returnsToList,
	rowFacts,
	saveState,
	sharedPaymentAccount,
	sheetStage,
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

describe("draftName", () => {
	it("uses the note, then the category, then the typed line", () => {
		expect(draftName(draft())).toBe("groceries");
		expect(draftName(draft({ notes: null }))).toBe("Groceries");
		expect(draftName(draft({ notes: null, categoryName: null }))).toBe(
			"250 groceries",
		);
	});
});

describe("list row", () => {
	it("says what is missing and what stands out", () => {
		const row = draft({
			categoryId: null,
			categoryName: null,
			date: "2020-12-14",
			income: true,
			alreadyAdded: true,
		});
		expect(rowFacts(row, true).map((fact) => [fact.text, fact.tone])).toEqual([
			["Pick a category", "missing"],
			[expect.any(String), undefined],
			["Money in", "income"],
			["Already added", "warning"],
			["Cash", undefined],
		]);
	});

	it("names the account only when there are several", () => {
		expect(rowFacts(draft(), false).map((fact) => fact.text)).toEqual([
			"Groceries",
			expect.any(String),
		]);
	});

	it("hides the account in the row when it is the shared one", () => {
		expect(rowFacts(draft(), true, "acc-1").map((fact) => fact.text)).toEqual([
			"Groceries",
			expect.any(String),
		]);
		expect(rowFacts(draft(), true, "acc-2").map((fact) => fact.text)).toEqual([
			"Groceries",
			expect.any(String),
			"Cash",
		]);
	});

	it("goes back to the list once a missing category is the last thing", () => {
		expect(returnsToList(draft({ categoryId: null }))).toBe(true);
		expect(returnsToList(draft({ categoryId: null, amount: null }))).toBe(
			false,
		);
		expect(returnsToList(draft())).toBe(false);
	});
});

describe("saveState", () => {
	const label = (rows: ReviewDraft[]) => saveState(rows).label;

	it("says what is missing when nothing can be saved", () => {
		expect(label([draft({ amount: null })])).toBe("Enter an amount");
		expect(label([draft({ amount: 0 })])).toBe("Enter an amount");
		expect(label([draft({ categoryId: null })])).toBe("Pick a category");
		expect(label([draft({ accountId: null })])).toBe("Choose an account");
		expect(saveState([draft({ categoryId: null })]).canSave).toBe(false);
	});

	it("counts the typed rows that are ready", () => {
		expect(label([draft()])).toBe("Save");
		expect(label([draft(), draft({ key: 2 })])).toBe("Save all 2");
		const partly = [draft(), draft({ key: 2, categoryId: null })];
		expect(saveState(partly)).toEqual({ canSave: true, label: "Save 1 of 2" });
	});

	it("never saves a bank fee without its payment", () => {
		const payment = draft({ bankMessage: true, categoryId: null });
		const fee = draft({ key: 2, bankMessage: true, bankFee: true });
		expect(saveState([payment, fee])).toEqual({
			canSave: false,
			label: "Pick a category",
		});
		expect(saveState([{ ...payment, categoryId: "cat-1" }, fee])).toEqual({
			canSave: true,
			label: "Save",
		});
	});

	it("says Save all for several bank payments, only when all are ready", () => {
		const one = draft({ bankMessage: true });
		const two = draft({ key: 2, bankMessage: true });
		expect(saveState([one, two])).toEqual({
			canSave: true,
			label: "Save all",
		});
		expect(saveState([one, { ...two, categoryId: null }])).toEqual({
			canSave: false,
			label: "Pick a category",
		});
	});

	it("names what is missing on the bank row that is not ready", () => {
		const payment = draft({ bankMessage: true });
		const fee = draft({ key: 2, bankMessage: true, categoryId: null });
		expect(saveState([payment, fee]).label).toBe("Pick a category");
	});
});

describe("removing a draft", () => {
	it("keeps the other rows with their keys and amounts", () => {
		const rows = [draft({ key: 1 }), draft({ key: 2, amount: 500 })];
		expect(draftsWithout(rows, 0)).toEqual([rows[1]]);
	});

	it("takes a payment's own fee with it", () => {
		const rows = [
			draft({ key: 1 }),
			draft({ key: 2, bankFee: true }),
			draft({ key: 3 }),
		];
		expect(draftsWithout(rows, 0)).toEqual([rows[2]]);
		expect(draftsWithout(rows, 1)).toEqual([rows[0], rows[2]]);
		expect(draftsWithout(rows, 2)).toEqual([rows[0], rows[1]]);
		expect(pickingAfterRemoval(1, 0, 2)).toBeNull();
		expect(pickingAfterRemoval(2, 0, 2)).toBe(0);
		expect(paymentCount(rows)).toBe(2);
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

	it("keeps the message when only its fee is removed", () => {
		expect(textAfterRemoval(message, fee, 1)).toBe(message);
	});

	it("takes a removed message out of a longer paste", () => {
		const other = "Rs. 750.00 sent to CITY MART.";
		const pasted = `${message}\r\n${other}\n\n${other} TID 1`;
		const second = draft({ text: other, bankMessage: true });
		expect(textAfterRemoval(pasted, second, 2)).toBe(
			`${message}\n\n${other} TID 1`,
		);
		expect(textAfterRemoval(pasted, payment, 2)).toBe(
			`${other}\n\n${other} TID 1`,
		);
	});

	it("takes out a message whose detail lines were apart from it", () => {
		const paid = "PKR 900.00 paid to CITY MART";
		const other = "PKR 100.00 paid to ALI KHAN";
		const pasted = `Fee: Rs. 5.00\nhello\n${paid}\n\n${other}\nFee: Rs. 5.00`;
		const row = draft({ text: `${paid}\nFee: Rs. 5.00`, bankMessage: true });
		expect(textAfterRemoval(pasted, row, 1)).toBe(
			`hello\n\n${other}\nFee: Rs. 5.00`,
		);
	});

	it("clears the message once no rows are left", () => {
		expect(textAfterRemoval(message, payment, 0)).toBe("");
	});
});

describe("money in after picking a category", () => {
	it("follows the category for a typed line", () => {
		expect(incomeAfterPick(draft(), true)).toBe(true);
		expect(incomeAfterPick(draft({ income: true }), false)).toBe(false);
		expect(incomeAfterPick(draft({ incomeText: true }), false)).toBe(true);
	});

	it("keeps what the bank message says", () => {
		const row = draft({ bankMessage: true, income: false });
		expect(incomeAfterPick(row, true)).toBe(false);
	});
});

describe("sheetStage", () => {
	it("checks rows while any are left, even after some were saved", () => {
		expect(sheetStage(1, 0)).toBe("check");
		expect(sheetStage(1, 1)).toBe("check");
	});

	it("shows the result once every row is handled, else the text box", () => {
		expect(sheetStage(0, 2)).toBe("done");
		expect(sheetStage(0, 0)).toBe("write");
	});
});

describe("sharedPaymentAccount", () => {
	it("returns the account when every payment uses it, ignoring fee rows", () => {
		const drafts = [
			draft({ key: 1 }),
			draft({ key: 2, accountId: "acc-1", accountName: "Cash" }),
			draft({ key: 3, bankFee: true, accountId: "acc-2", accountName: "Bank" }),
		];
		expect(sharedPaymentAccount(drafts, true)).toEqual({
			id: "acc-1",
			name: "Cash",
		});
	});

	it("returns null when payments use different accounts", () => {
		const drafts = [
			draft({ key: 1 }),
			draft({ key: 2, accountId: "acc-2", accountName: "Bank" }),
		];
		expect(sharedPaymentAccount(drafts, true)).toBeNull();
	});

	it("returns null when a payment has no account", () => {
		const drafts = [
			draft({ key: 1 }),
			draft({ key: 2, accountId: null, accountName: null }),
		];
		expect(sharedPaymentAccount(drafts, true)).toBeNull();
	});

	it("returns null with one account", () => {
		expect(sharedPaymentAccount([draft()], false)).toBeNull();
	});
});
