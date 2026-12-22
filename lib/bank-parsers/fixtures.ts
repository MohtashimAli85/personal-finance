/**
 * Bank email parser regression fixtures. Each one is a real-world alert
 * shape with the personal details replaced - add one whenever a new format
 * turns up, since banks reword these mails without warning and this is what
 * catches it before transactions start going missing.
 *
 * Consumed by test/bank-parsers.test.ts (vitest / CI) and by
 * scripts/check-parsers.ts (a quick CLI runner with readable pass/fail output).
 */
import type { BankEmail } from "./types";

export interface Fixture {
	name: string;
	email: Partial<BankEmail> & { body: string };
	expect:
		| {
				transaction: false;
				failure?: "not-a-transaction" | "unrecognized-format";
		  }
		| {
				transaction: true;
				amount: number;
				date: string;
				type: "income" | "expense";
				description: string;
				fee?: number;
		  };
}

const bank = (body: string) => ({
	from: "Bank Alerts <alerts@examplebank.com>",
	body,
});

const sms = (from: string, body: string, receivedAt: string) => ({
	from,
	body,
	receivedAt,
});

const wallet = (subject: string) => ({
	from: "Wallet <service@examplewallet.com>",
	subject,
	receivedAt: "Fri, 16 Oct 2026 19:36:24 +0500 (PKT)",
	body: "",
});

export const FIXTURES: Fixture[] = [
	{
		name: "wallet subject: top-up from a bank account",
		email: wallet("Rs. 5,000 added from Bank-1234! 🎉"),
		expect: {
			transaction: true,
			amount: 5000,
			date: "2026-10-16T12:00:00.000Z",
			type: "income",
			description: "Bank-1234",
		},
	},
	{
		name: "wallet subject: money sent",
		email: wallet("You sent Rs. 750 to Ahmed Khan 💸"),
		expect: {
			transaction: true,
			amount: 750,
			date: "2026-10-16T12:00:00.000Z",
			type: "expense",
			description: "Ahmed Khan",
		},
	},
	{
		name: "wallet subject: money received",
		email: wallet("You got Rs. 3,200 from Sara Malik 🎉"),
		expect: {
			transaction: true,
			amount: 3200,
			date: "2026-10-16T12:00:00.000Z",
			type: "income",
			description: "Sara Malik",
		},
	},
	{
		name: "wallet subject: card spend",
		email: wallet("You spent Rs. 1,200 at Foodpanda"),
		expect: {
			transaction: true,
			amount: 1200,
			date: "2026-10-16T12:00:00.000Z",
			type: "expense",
			description: "Foodpanda",
		},
	},
	{
		name: "wallet subject: promo quoting an amount is not a transaction",
		email: wallet("Get Rs. 500 off your first payment at Foodpanda"),
		expect: { transaction: false },
	},
	{
		name: "bank: instant transfer out",
		email: bank(
			"Dear Customer, PKR 640.00 sent from your account xxx1234 with the following details: Beneficiary Account Title: : K.SPORTS Branch : MAIN BR Transaction Date : 13-Sep-2026 Transaction Time : 17:47",
		),
		expect: {
			transaction: true,
			amount: 640,
			date: "2026-09-13T12:00:00.000Z",
			type: "expense",
			description: "K.SPORTS",
		},
	},
	{
		name: "bank: card purchase (merchant name must not swallow later labels)",
		email: bank(
			"Dear Customer, PKR 4,957.00 is Debited from your account xxx1234 with the following details: Mode : for card used Merchant Name : CITY SUPER MART Branch : MAIN BR Transaction Date : 13-Sep-2026 Transaction Time : 17:25",
		),
		expect: {
			transaction: true,
			amount: 4957,
			date: "2026-09-13T12:00:00.000Z",
			type: "expense",
			description: "CITY SUPER MART",
		},
	},
	{
		name: "bank: ATM withdrawal falls back to terminal name",
		email: bank(
			"Dear Customer, PKR 20,000.00 is Debited from your account xxx1234 with the following details: Mode : VISA ATM CW Terminal Name : CANTT BRANCH Branch : MAIN BR Transaction Date : 04-Sep-2026 Transaction Time : 08:32",
		),
		expect: {
			transaction: true,
			amount: 20000,
			date: "2026-09-04T12:00:00.000Z",
			type: "expense",
			description: "CANTT BRANCH",
		},
	},
	{
		name: "bank: bill payment falls back to mode",
		email: bank(
			"Dear Customer, PKR 3,055.00 is Debited from your account xxx1234 with the following details: Mode : 1BILL INVOICES 10000000000000000001 Branch : MAIN BR Transaction Date : 09-Sep-2026 Transaction Time : 14:50",
		),
		expect: {
			transaction: true,
			amount: 3055,
			date: "2026-09-09T12:00:00.000Z",
			type: "expense",
			description: "1BILL INVOICES",
		},
	},
	{
		name: "bank: beneficiary with wallet suffixes",
		email: bank(
			"Dear Customer, PKR 3,200.00 sent from your account xxx1234 with the following details: Beneficiary Account : SARA MALIK EASYPAISA-TELENOR-xxxBANK Branch : MAIN BR Transaction Date : 12-Sep-2026 Transaction Time : 11:15 Fee: Fee: Rs.0",
		),
		expect: {
			transaction: true,
			amount: 3200,
			date: "2026-09-12T12:00:00.000Z",
			type: "expense",
			description: "SARA MALIK",
		},
	},
	{
		name: "bank: login alert is not a transaction",
		email: bank(
			"Dear Customer, You have successfully logged on to the Mobile App at 13/09/2026 05:46 PM. If you do not recognize this login attempt, please immediately call our 24/7 helpline.",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "bank: marketing mail is not a transaction",
		email: bank(
			"Dear Customer, Assalam o Alaikum! Haven't used your Debit Card internationally since September 2025? Enjoy 0% Foreign Transaction Fee. Offer valid till September 30, 2026.",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "bank: labelled debit alert",
		email: bank(
			"Dear Customer, your account has been debited with PKR 1,250.00. Merchant Name: CARREFOUR MALL Transaction Date: 10-Sep-2026 Available Balance: PKR 45,000.00",
		),
		expect: {
			transaction: true,
			amount: 1250,
			date: "2026-09-10T12:00:00.000Z",
			type: "expense",
			description: "CARREFOUR MALL",
		},
	},
	{
		name: "bank: credit with slash date",
		email: bank(
			"Your account has been credited with Rs. 85,000.00 on 05/09/2026. Narration: SALARY SEPTEMBER",
		),
		expect: {
			transaction: true,
			amount: 85000,
			date: "2026-09-05T12:00:00.000Z",
			type: "income",
			description: "SALARY SEPTEMBER",
		},
	},
	{
		name: "bank: no body date falls back to the email header date",
		email: {
			...bank(
				"You spent USD 15.99 at NETFLIX.COM using your card ending 1234.",
			),
			receivedAt: "Sat, 12 Sep 2026 11:16:35 +0500",
		},
		expect: {
			transaction: true,
			amount: 15.99,
			date: "2026-09-12T12:00:00.000Z",
			type: "expense",
			description: "NETFLIX.COM",
		},
	},
	{
		name: "bank: currency written after the amount",
		email: bank(
			"Dear Customer, 2,500.00 PKR has been deducted from your account xxx1234 at CITY PHARMACY on 15-Oct-2026.",
		),
		expect: {
			transaction: true,
			amount: 2500,
			date: "2026-10-15T12:00:00.000Z",
			type: "expense",
			description: "CITY PHARMACY",
		},
	},
	{
		name: "bank: reference number before the amount is not the amount",
		email: bank(
			"Funds transfer Ref 12345 PKR 1,000.00 debited from your account xxx1234 on 18-Oct-2026. Beneficiary Name: AHMED KHAN",
		),
		expect: {
			transaction: true,
			amount: 1000,
			date: "2026-10-18T12:00:00.000Z",
			type: "expense",
			description: "AHMED KHAN",
		},
	},
	{
		name: "bank: table-style alert with no currency on the amount",
		email: bank(
			"Transaction Alert Account: xxx1234 Transaction Type: Debit Amount: 3,450.00 Merchant: FOODPANDA Date: 20-Oct-2026",
		),
		expect: {
			transaction: true,
			amount: 3450,
			date: "2026-10-20T12:00:00.000Z",
			type: "expense",
			description: "FOODPANDA",
		},
	},
	{
		name: "bank: credit card spend is an expense, not income",
		email: bank(
			"Your credit card ending 1234 was used for PKR 899.00 at DARAZ.PK on 21 Oct 2026.",
		),
		expect: {
			transaction: true,
			amount: 899,
			date: "2026-10-21T12:00:00.000Z",
			type: "expense",
			description: "DARAZ.PK",
		},
	},
	{
		name: "bank: refund to a debit card is income",
		email: bank(
			"PKR 1,500.00 has been refunded to your debit card ending 1234 by DARAZ.PK on 22-Oct-2026.",
		),
		expect: {
			transaction: true,
			amount: 1500,
			date: "2026-10-22T12:00:00.000Z",
			type: "income",
			description: "DARAZ.PK",
		},
	},
	{
		name: "zero-amount receipt must never import",
		email: {
			from: "<receipts@examplewallet.com>",
			subject: "Money Transfer Receipt",
			body: "Your transfer receipt. Amount Rs.0.00 Fee Rs.0.00 Date 07-Sep-2026",
		},
		expect: { transaction: false },
	},
	{
		name: "OTP mail quoting an amount is not imported (no direction word)",
		email: bank(
			"Your OTP is 493021 for a transaction of PKR 5,000.00. Do not share it with anyone.",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "wallet: QR payment received is income (payment noun must not flip it)",
		email: {
			from: "Wallet Alerts <alerts@examplewallet.com>",
			receivedAt: "Sun, 15 Nov 2026 20:11:30 +0500",
			body: "Dear Customer, You have received a QR payment of Rs 2,500.00 on 15/11/2026 at 20:11:24. Your new balance is Rs 29,284.10. TID: 100000000001 For more information please visit our website or call our merchant helpline 8000. Thank you for using our Business app!",
		},
		expect: {
			transaction: true,
			amount: 2500,
			date: "2026-11-15T12:00:00.000Z",
			type: "income",
			description: "QR Payment",
		},
	},

	{
		name: "sms 8079: sent via RAAST to an IBAN-tagged payee",
		email: sms(
			"8079",
			"PKR 2,500.00 sent to A.KHAN PK12TMFBxx1234 as RAAST payment from your AC# xxx9876 of MAIN BR CITY on 03-Nov-26 at 14:05 TID:123456.",
			"2026-11-03T14:05:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 2500,
			date: "2026-11-03T12:00:00.000Z",
			type: "expense",
			description: "A.KHAN",
		},
	},
	{
		name: "sms 8079: transfer to a wallet-tagged payee keeps the fee",
		email: sms(
			"8079",
			"PKR 5,700.00 sent to SARA AHMED EASYPAISA-TELENOR-xxxBANK from your A/C xxx9876 on 21-Dec-26 at 14:19 Fee: Rs.5.00 TID:123456 UAN 111222333",
			"2026-12-21T14:19:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 5700,
			date: "2026-12-21T12:00:00.000Z",
			type: "expense",
			description: "SARA AHMED",
			fee: 5,
		},
	},
	{
		name: "sms 8079: transfer to a bank-tagged payee keeps the fee",
		email: sms(
			"8079",
			"PKR 12,000.00 sent to BILAL RAZA JS-xxxBANK from your A/C xxx9876 on 02-Dec-26 at 10:11 Fee: Rs.10 TID:123456 UAN 111222333",
			"2026-12-02T10:11:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 12000,
			date: "2026-12-02T12:00:00.000Z",
			type: "expense",
			description: "BILAL RAZA",
			fee: 10,
		},
	},
	{
		name: "sms 8079: payee in brackets stops before the bracket",
		email: sms(
			"8079",
			"PKR 4,250.00 sent to USMAN TARIQ (MBL AC from your A/C xxx9876 on 28-Nov-26 at 09:00 TID:123456 UAN 111222333",
			"2026-11-28T09:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 4250,
			date: "2026-11-28T12:00:00.000Z",
			type: "expense",
			description: "USMAN TARIQ",
		},
	},
	{
		name: "sms 8079: card charge at a merchant",
		email: sms(
			"8079",
			"PKR 1,450.00 charged at CITY SUPER MART for card used, from A/C xxx9876 (MAIN BR CITY) on 28-Nov-26 at 18:30 TID:123456",
			"2026-11-28T18:30:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 1450,
			date: "2026-11-28T12:00:00.000Z",
			type: "expense",
			description: "CITY SUPER MART",
		},
	},
	{
		name: "sms 8079: internet purchase at a merchant",
		email: sms(
			"8079",
			"PKR 3,000.00 charged at HOPE FOUNDATION as internet purchase, from A/C xxx9876 (MAIN BR CITY) on 05-Dec-26 at 12:00 TID:123456",
			"2026-12-05T12:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 3000,
			date: "2026-12-05T12:00:00.000Z",
			type: "expense",
			description: "HOPE FOUNDATION",
		},
	},
	{
		name: "sms 8079: biller payment drops the reference numbers",
		email: sms(
			"8079",
			"PKR 3,412.00 is debited as POWERCO 1234567 9876 from your A/C xxx9876 on 10-Dec-26 at 08:00 TID:123456 UAN 111222333",
			"2026-12-10T08:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 3412,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "POWERCO",
		},
	},
	{
		name: "sms 8079: biller name starting with a digit stops before the reference",
		email: sms(
			"8079",
			"PKR 1,234.00 is debited as 1BILL INVOICES 1234567890123456 from your A/C xxx9876 on 10-Dec-26 at 08:00 TID:123456 UAN 111222333",
			"2026-12-10T08:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 1234,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "1BILL INVOICES",
		},
	},
	{
		name: "sms 8079: wallet load keeps the wallet name",
		email: sms(
			"8079",
			"PKR 20,000.00 is debited as WALLETAPP - Load Wallet from your A/C xxx9876 on 12-Oct-26 at 11:00 TID:123456 UAN 111222333",
			"2026-10-12T11:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 20000,
			date: "2026-10-12T12:00:00.000Z",
			type: "expense",
			description: "WALLETAPP - Load Wallet",
		},
	},
	{
		name: "sms 8079: cash withdrawal from an ATM",
		email: sms(
			"8079",
			"PKR 20,000.00 cash withdrawn from ATM MAIN BR CITY from A/C xxx9876 MAIN BR CITY on 29-Nov-26 at 19:00 TID:123456  UAN 111222333",
			"2026-11-29T19:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 20000,
			date: "2026-11-29T12:00:00.000Z",
			type: "expense",
			description: "Cash withdrawal",
		},
	},
	{
		name: "sms 8079: inbound remittance is income with the payer name",
		email: sms(
			"8079",
			"Remittance of PKR 400,000.00 received from ACME LTD Ali Khan ALFALAH-xxx1234 to A/C xxx9876 of MAIN BR CITY on 01-Dec-26 at 09:00 TID:123456",
			"2026-12-01T09:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 400000,
			date: "2026-12-01T12:00:00.000Z",
			type: "income",
			description: "ACME LTD Ali Khan",
		},
	},
	{
		name: "sms 8079: login OTP is not a transaction",
		email: sms(
			"8079",
			"<#> Your OTP code is 123456. AbC1dEf2",
			"2026-12-01T09:00:00+05:00",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "sms 8079: e-commerce OTP quoting an amount is not a transaction",
		email: sms(
			"8079",
			"Your e-commerce transaction OTP is 123456 for amount PKR 500.00 using Debit Card 1234 at SOMESHOP. Valid for 5 mins.",
			"2026-12-01T09:00:00+05:00",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "sms 8156 (ISP biller): invoice is not a transaction",
		email: sms(
			"8156",
			"[NetCo] Dear Customer, your invoice for the current month has been generated. Payable amount PKR 4,500/- Due Date is 10-Dec-26.",
			"2026-12-01T09:00:00+05:00",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "sms 8156 (ISP biller): bill payment receipt is not a bank transaction",
		email: sms(
			"8156",
			"[NetCo] Dear Customer, Payment received PKR 4,500.00 on 08-Dec-26.Current balance is PKR 0.00 for your account.",
			"2026-12-08T09:00:00+05:00",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "sms 8156 (ISP biller): support ticket is not a transaction",
		email: sms(
			"8156",
			"[NetCo] Your reported request under ticket ABC123 has been addressed.",
			"2026-12-01T09:00:00+05:00",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "sms 8079: federal excise on a debit is a bank fee",
		email: sms(
			"8079",
			"PKR 50.00 is debited as FED AMOUNT from your A/C xxx9876 on 10-Dec-26 at 08:00 TID:123456 UAN 111222333",
			"2026-12-10T08:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 50,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "Bank fee",
		},
	},
	{
		name: "sms 8079: SMS alert annual charge is a bank fee",
		email: sms(
			"8079",
			"PKR 100.00 is debited as SMS ALERT ANNUAL from your A/C xxx9876 on 10-Dec-26 at 08:00 TID:123456 UAN 111222333",
			"2026-12-10T08:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 100,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "Bank fee",
		},
	},
	{
		name: "sms 8079: card SMS charge is a bank fee",
		email: sms(
			"8079",
			"PKR 20.00 is debited as CARDS/SMS from your A/C xxx9876 on 10-Dec-26 at 08:00 TID:123456 UAN 111222333",
			"2026-12-10T08:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 20,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "Bank fee",
		},
	},
	{
		name: "sms 8079: excise duty is a bank fee",
		email: sms(
			"8079",
			"PKR 25.00 is debited as EXCISE DUTY from your A/C xxx9876 on 10-Dec-26 at 08:00 TID:123456 UAN 111222333",
			"2026-12-10T08:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 25,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "Bank fee",
		},
	},
	{
		name: "sms 8079: withholding tax is a bank fee",
		email: sms(
			"8079",
			"PKR 75.00 is debited as WITHHOLDING TAX from your A/C xxx9876 on 10-Dec-26 at 08:00 TID:123456 UAN 111222333",
			"2026-12-10T08:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 75,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "Bank fee",
		},
	},
	{
		name: "sms 8079: a single initial is not a payee",
		email: sms(
			"8079",
			"PKR 1,000.00 is debited as M. from your A/C xxx9876 on 10-Dec-26 at 08:00 TID:123456 UAN 111222333",
			"2026-12-10T08:00:00+05:00",
		),
		expect: {
			transaction: true,
			amount: 1000,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "Bank Transaction",
		},
	},
	{
		name: "bank: debit alert with a current balance line is a transaction",
		email: bank(
			"PKR 500.00 debited from A/C xxx9876 at FOODMART on 10-Dec-26 at 08:00. Current balance is PKR 12,000.00.",
		),
		expect: {
			transaction: true,
			amount: 500,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "FOODMART",
		},
	},
	{
		name: "verification: use code to authorize a debit is not a transaction",
		email: bank(
			"Use code 884422 to authorize debit of PKR 10,000 from your account.",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "verification: OTP code quoting an amount is not a transaction",
		email: bank(
			"Your OTP code is 493021 for PKR 5,000 transfer. Do not share it.",
		),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "verification: code then OTP word is not a transaction",
		email: bank("493021 is your OTP. Do not share it with anyone."),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "verification: one-time password (OTP) is not a transaction",
		email: bank("One-time password (OTP) is 774410 for a login attempt."),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "verification: verification code with validity is not a transaction",
		email: bank("Verification code: 556610. Valid for 5 mins."),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "verification: security code is not a transaction",
		email: bank("Your security code is 99182."),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "verification: login code is not a transaction",
		email: bank("Login code 120934 for your mobile banking app."),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "verification: passcode is not a transaction",
		email: bank("Your passcode is 4471."),
		expect: { transaction: false, failure: "not-a-transaction" },
	},
	{
		name: "debit alert ending with OTP advice still imports",
		email: bank(
			"Never share your OTP or PIN with anyone. PKR 2,500 debited from acc xx1234 to SAMPLE SHOP on 10-Dec-26. Ref 123456.",
		),
		expect: {
			transaction: true,
			amount: 2500,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "SAMPLE SHOP",
		},
	},
	{
		name: "debit alert with a transaction code still imports",
		email: bank(
			"PKR 1,200 debited from your account xx1234 at SAMPLE SHOP on 10-Dec-26. Transaction code 884422.",
		),
		expect: {
			transaction: true,
			amount: 1200,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "SAMPLE SHOP",
		},
	},
	{
		name: "debit alert with an authorization code still imports",
		email: bank(
			"Authorization code 556677: PKR 3,400 debited from account xx9876 to ALPHA STORE, 12-Dec-26.",
		),
		expect: {
			transaction: true,
			amount: 3400,
			date: "2026-12-12T12:00:00.000Z",
			type: "expense",
			description: "ALPHA STORE",
		},
	},
	{
		name: "debit alert with do-not-share card advice and a reference still imports",
		email: bank(
			"PKR 900 debited to ALI KHAN on 10-Dec-26. Do not share your card details. Ref 123456.",
		),
		expect: {
			transaction: true,
			amount: 900,
			date: "2026-12-10T12:00:00.000Z",
			type: "expense",
			description: "ALI KHAN",
		},
	},
	{
		name: "transfer alert with a reference number and OTP advice still imports",
		email: bank(
			"Rs. 750 sent from your account to AHMED KHAN on 11-Dec-26. Reference 998877. Never share OTP with anyone.",
		),
		expect: {
			transaction: true,
			amount: 750,
			date: "2026-12-11T12:00:00.000Z",
			type: "expense",
			description: "AHMED KHAN",
		},
	},
];
