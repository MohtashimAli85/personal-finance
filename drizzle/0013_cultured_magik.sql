ALTER TABLE `accounts` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `accounts` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `app_settings` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `bank_sender_configs` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `bank_sender_configs` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `budget_months` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `budget_months` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `categories` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `categories` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `category_group` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `category_group` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `chats` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `gmail_messages` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `gmail_messages` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `gmail_sync_state` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `goals` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `goals` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `monthly_budgets` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `monthly_budgets` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `rejected_bank_imports` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `rejected_bank_imports` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `transactions` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `transactions` ADD `deleted_at` integer;--> statement-breakpoint
UPDATE `accounts` SET `updated_at` = COALESCE(CAST(unixepoch(created_at) * 1000 AS INTEGER), CAST(unixepoch('subsec') * 1000 AS INTEGER));--> statement-breakpoint
UPDATE `bank_sender_configs` SET `updated_at` = COALESCE(CAST(unixepoch(created_at) * 1000 AS INTEGER), CAST(unixepoch('subsec') * 1000 AS INTEGER));--> statement-breakpoint
UPDATE `budget_months` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER);--> statement-breakpoint
UPDATE `categories` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER);--> statement-breakpoint
UPDATE `category_group` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER);--> statement-breakpoint
UPDATE `chat_messages` SET `updated_at` = COALESCE(CAST(unixepoch(created_at) * 1000 AS INTEGER), CAST(unixepoch('subsec') * 1000 AS INTEGER));--> statement-breakpoint
UPDATE `gmail_messages` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER);--> statement-breakpoint
UPDATE `goals` SET `updated_at` = COALESCE(CAST(unixepoch(created_at) * 1000 AS INTEGER), CAST(unixepoch('subsec') * 1000 AS INTEGER));--> statement-breakpoint
UPDATE `monthly_budgets` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER);--> statement-breakpoint
UPDATE `rejected_bank_imports` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER);--> statement-breakpoint
UPDATE `transactions` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER);--> statement-breakpoint
CREATE TRIGGER `trg_accounts_updated_at_insert`
AFTER INSERT ON `accounts`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `accounts` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_accounts_updated_at_update`
AFTER UPDATE ON `accounts`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `accounts` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_bank_sender_configs_updated_at_insert`
AFTER INSERT ON `bank_sender_configs`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `bank_sender_configs` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_bank_sender_configs_updated_at_update`
AFTER UPDATE ON `bank_sender_configs`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `bank_sender_configs` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_budget_months_updated_at_insert`
AFTER INSERT ON `budget_months`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `budget_months` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_budget_months_updated_at_update`
AFTER UPDATE ON `budget_months`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `budget_months` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_categories_updated_at_insert`
AFTER INSERT ON `categories`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `categories` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_categories_updated_at_update`
AFTER UPDATE ON `categories`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `categories` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_category_group_updated_at_insert`
AFTER INSERT ON `category_group`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `category_group` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_category_group_updated_at_update`
AFTER UPDATE ON `category_group`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `category_group` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_chat_messages_updated_at_insert`
AFTER INSERT ON `chat_messages`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `chat_messages` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_chat_messages_updated_at_update`
AFTER UPDATE ON `chat_messages`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `chat_messages` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_gmail_messages_updated_at_insert`
AFTER INSERT ON `gmail_messages`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `gmail_messages` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_gmail_messages_updated_at_update`
AFTER UPDATE ON `gmail_messages`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `gmail_messages` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_goals_updated_at_insert`
AFTER INSERT ON `goals`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `goals` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_goals_updated_at_update`
AFTER UPDATE ON `goals`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `goals` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_monthly_budgets_updated_at_insert`
AFTER INSERT ON `monthly_budgets`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `monthly_budgets` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_monthly_budgets_updated_at_update`
AFTER UPDATE ON `monthly_budgets`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `monthly_budgets` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_rejected_bank_imports_updated_at_insert`
AFTER INSERT ON `rejected_bank_imports`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `rejected_bank_imports` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_rejected_bank_imports_updated_at_update`
AFTER UPDATE ON `rejected_bank_imports`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `rejected_bank_imports` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_transactions_updated_at_insert`
AFTER INSERT ON `transactions`
FOR EACH ROW
WHEN NEW.`updated_at` = 0
BEGIN
    UPDATE `transactions` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_transactions_updated_at_update`
AFTER UPDATE ON `transactions`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `transactions` SET `updated_at` = CAST(unixepoch('subsec') * 1000 AS INTEGER)
    WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_app_settings_updated_at_update`
AFTER UPDATE ON `app_settings`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `app_settings` SET `updated_at` = datetime('now') WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_chats_updated_at_update`
AFTER UPDATE ON `chats`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `chats` SET `updated_at` = datetime('now') WHERE rowid = NEW.rowid;
END;--> statement-breakpoint
CREATE TRIGGER `trg_gmail_sync_state_updated_at_update`
AFTER UPDATE ON `gmail_sync_state`
FOR EACH ROW
WHEN NEW.`updated_at` IS OLD.`updated_at` OR NEW.`updated_at` = OLD.`updated_at`
BEGIN
    UPDATE `gmail_sync_state` SET `updated_at` = datetime('now') WHERE rowid = NEW.rowid;
END;
