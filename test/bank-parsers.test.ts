import { describe, expect, it } from "vitest";
import { parseBankEmail } from "@/lib/bank-parsers";
import { FIXTURES } from "@/lib/bank-parsers/fixtures";
import { readPayee } from "@/lib/bank-parsers/payee";

describe("bank email parsers", () => {
	for (const fixture of FIXTURES) {
		it(fixture.name, () => {
			const outcome = parseBankEmail({
				from: fixture.email.from ?? null,
				subject: fixture.email.subject ?? null,
				receivedAt: fixture.email.receivedAt ?? null,
				body: fixture.email.body,
			});

			if (fixture.expect.transaction) {
				expect(outcome.transaction).not.toBeNull();
				expect(outcome.transaction?.amount).toBe(fixture.expect.amount);
				expect(outcome.transaction?.date).toBe(fixture.expect.date);
				expect(outcome.transaction?.type).toBe(fixture.expect.type);
				expect(outcome.transaction?.description).toBe(
					fixture.expect.description,
				);
				expect(outcome.transaction?.fee).toBe(fixture.expect.fee);
			} else {
				expect(outcome.transaction).toBeNull();
				if (fixture.expect.failure) {
					expect(outcome.failure).toBe(fixture.expect.failure);
				}
			}
		});
	}
});

describe("bank payee", () => {
	it("stops the name before 'in your account'", () => {
		expect(
			readPayee(
				"PKR 25,000.00 received from BILAL AHMED in your account on 23-Dec-2026.",
			),
		).toBe("BILAL AHMED");
	});

	it("keeps 'IN' when it is part of the merchant name", () => {
		expect(readPayee("Rs. 900.00 paid to DINE IN on 23-Dec-2026")).toBe(
			"DINE IN",
		);
	});
});
