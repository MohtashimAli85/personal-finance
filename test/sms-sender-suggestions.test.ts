import { describe, expect, it } from "vitest";
import type { SmsMessage } from "@/lib/mail/sms-inbox";
import { rankSmsSenderSuggestions } from "@/lib/mail/sms-sender-suggestions";

const sms = (address: string, body: string): SmsMessage => ({
	id: address + body,
	address,
	body,
	date: 0,
});
const debit = "PKR 1,500.00 debited from A/C **1234 at FOODPANDA";
const promo = "Win big this Eid! Visit our branch today.";

describe("rankSmsSenderSuggestions", () => {
	it("keeps senders with at least two amount messages, busiest first", () => {
		expect(
			rankSmsSenderSuggestions([
				sms("8287", debit),
				sms("HBL", debit),
				sms("8287", "Rs. 250 credited to your account"),
				sms("8287", promo),
				sms("HBL", "Rs 90 debited"),
				sms("HBL", debit),
				sms("PROMO", promo),
				sms("PROMO", promo),
				sms("ONEOFF", debit),
			]),
		).toEqual([
			{ email: "hbl", accountName: "HBL", count: 3 },
			{ email: "8287", accountName: "8287", count: 2 },
		]);
	});

	it("lowercases addresses so they match saved senders", () => {
		expect(
			rankSmsSenderSuggestions([sms("Meezan", debit), sms("MEEZAN", debit)]),
		).toEqual([{ email: "meezan", accountName: "MEEZAN", count: 2 }]);
	});

	it("returns at most eight senders", () => {
		const many = Array.from({ length: 10 }, (_, i) => [
			sms(`BANK${i}`, debit),
			sms(`BANK${i}`, debit),
		]).flat();
		expect(rankSmsSenderSuggestions(many)).toHaveLength(8);
	});

	it("drops promotional sender names", () => {
		const promos = [
			"Enjoy 15GB offer for Rs. 699, valid till Sunday. Get the bundle now.",
			"Mega sale: Rs. 50 off your next recharge, hurry!",
			"Get 34GB package for Rs. 1,000 credited as bonus, reply YES.",
		];
		expect(
			rankSmsSenderSuggestions([
				sms("699offer", promos[0]),
				sms("699offer", promos[0]),
				sms("15gb offer", promos[0]),
				sms("15gb offer", promos[0]),
				sms("sale offers", promos[1]),
				sms("sale offers", promos[1]),
				sms("Free Deals", promos[2]),
				sms("Free Deals", promos[2]),
			]),
		).toEqual([]);
	});

	it("drops telecom sender ids that only send offers", () => {
		const offer = "Rs. 699 for 34GB data package. Reply YES to activate.";
		expect(
			rankSmsSenderSuggestions([
				sms("Telenor", offer),
				sms("Telenor", offer),
				sms("Telenor", offer),
			]),
		).toEqual([]);
	});

	it("keeps a telecom sender only when its messages are real debits or credits", () => {
		expect(
			rankSmsSenderSuggestions([
				sms("Jazz", "PKR 50.00 debited from your balance for a service fee"),
				sms("Jazz", "PKR 50.00 debited from your balance for a service fee"),
			]),
		).toEqual([{ email: "jazz", accountName: "JAZZ", count: 2 }]);
	});

	it("requires a money movement word, not just an amount", () => {
		expect(
			rankSmsSenderSuggestions([
				sms("8156", "Payable amount PKR 4,500/- for your plan"),
				sms("8156", "Your monthly plan costs PKR 4,500 per month"),
				sms("8156", "Your reported request has been addressed."),
			]),
		).toEqual([]);
	});

	it("ignores OTP messages that quote an amount", () => {
		const otp =
			"Your e-commerce transaction OTP is 123456 for amount PKR 500.00 using Debit Card 1234 at SOMESHOP. Valid for 5 mins.";
		expect(
			rankSmsSenderSuggestions([sms("8079", otp), sms("8079", otp)]),
		).toEqual([]);
	});

	it("does not suggest an ISP biller that only sends invoices and receipts", () => {
		expect(
			rankSmsSenderSuggestions([
				sms(
					"8156",
					"[NetCo] Dear Customer, your invoice for the current month has been generated. Payable amount PKR 4,500/- Due Date is 10-Dec-26.",
				),
				sms(
					"8156",
					"[NetCo] Dear Customer, Payment received PKR 4,500.00 on 08-Dec-26.Current balance is PKR 0.00 for your account.",
				),
				sms(
					"8156",
					"[NetCo] Your reported request under ticket ABC123 has been addressed.",
				),
			]),
		).toEqual([]);
	});

	it("keeps a bank whose debit alerts end with the balance", () => {
		const alert =
			"PKR 1,500.00 debited from A/C **1234 at FOODPANDA on 18-Dec-26. Current balance is PKR 12,000.00.";
		expect(
			rankSmsSenderSuggestions([sms("8156", alert), sms("8156", alert)]),
		).toEqual([{ email: "8156", accountName: "8156", count: 2 }]);
	});
});
