# Privacy policy

Last updated: 2026-12-23

Personal Finance is a budgeting app with no account and no server run by us. Your data stays on your device, except for the optional features below.

## What is stored and where

- Your accounts, transactions, budgets, goals, settings and AI coach chats are stored in one database file in the app's private storage.
- The database is encrypted with SQLCipher. Its key, your AI keys and your Gmail app password are kept in the device's secure storage (Android Keystore on phones).
- Android cloud backup is off.

## Bank messages shared with the app (Android)

- The Android app does not ask for SMS access. It only sees a bank message when you share it to Personal Finance from your SMS app, or paste it using **Paste a message** on the Bank transactions page.
- The message is read on your phone. Nothing is sent to us.
- If you turn on cloud AI (see below), the amount and payee of that message may be sent to suggest a category (the payee the app read from the message, at most 60 characters). The full message text is not sent.
- A bank message pasted into the ordinary **+** box is treated as a line you typed, so the whole line may be sent (see Quick add below).

## SMS (Android builds with automatic SMS import)

Versions built with automatic SMS import (build setting `VITE_SMS_IMPORT=1`) work like this:

- The app reads SMS only after you tap "Allow SMS access" and accept the Android prompt.
- To suggest senders, it reads the last 90 days of SMS on your phone and keeps only sender names.
- Each sync reads your inbox but stores only messages from the senders you chose, in the app's database on your phone.
- Besides Sync, the app also syncs when you open or return to it, or open Bank transactions, if SMS access is allowed, a sender is on and the last sync was over 5 minutes ago. No prompt is shown.
- It does not listen for incoming messages.

## Gmail (computer app only)

- You connect with a Gmail app password. The app reads alert emails from your chosen senders over IMAP and stores them on your computer.

## AI: what is sent, and to whom

Without an AI key, nothing goes to an AI company. If you add a key from Groq, Google Gemini, Anthropic or OpenAI, these are sent to that company:

- **Bank messages and emails** from your chosen senders, when the app asks AI to read them. Messages the app recognises as not transactions, such as one-time passcodes, login alerts and promotions, are not sent.
- **Quick add:** a line you typed or pasted into the **+** box that the app could not match to a category, with your category names.
- **Shared bank messages:** the amount and payee of a message you shared or pasted that the app could not match to a category, with your category names. The full message is not sent.
- **AI coach:** your chat messages, and what the coach looks up: balances, budget, spending, goals and matching transactions.

If you add several keys, the app tries them in order when one fails. Each company's privacy policy applies.

On a computer, the coach can use Ollama or LM Studio, which stays local.

## On-device AI model

- You can download an AI model that runs on your phone. The file comes from Hugging Face (huggingface.co), which sees your internet address.
- With the on-device model, bank messages and quick-add lines are read on your phone and are not sent anywhere.

## Analytics and sharing

The app has no analytics, advertising or crash-reporting code. We do not sell or share your data, because we never receive it.

## Backups

- Backup files are encrypted with a passphrase you choose (at least 8 characters). You choose where they are saved.
- Backups do not contain your AI keys or Gmail app password.

## Deleting your data

- Settings, then Erase all data, deletes your accounts, transactions, settings, chats, AI keys and saved Gmail app password on this device. This cannot be undone.
- Uninstalling the app removes its private data from your phone.
- The app does not delete backup files or your SMS inbox.
- To delete what an AI company received, contact that company.

## Children

The app is not made for children and does not knowingly collect their data.

## Changes

If the data that leaves your device changes, we update this page and its date.

## Contact

Open an issue at https://github.com/MohtashimAli85/personal-finance/issues.
