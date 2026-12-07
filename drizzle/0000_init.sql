CREATE TABLE `accounts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`provider` text DEFAULT 'custom' NOT NULL,
	`imap_host` text NOT NULL,
	`imap_port` integer DEFAULT 993 NOT NULL,
	`imap_secure` integer DEFAULT true NOT NULL,
	`smtp_host` text NOT NULL,
	`smtp_port` integer DEFAULT 465 NOT NULL,
	`smtp_secure` integer DEFAULT true NOT NULL,
	`username` text NOT NULL,
	`password` text NOT NULL,
	`color` integer DEFAULT 0 NOT NULL,
	`uid_validity` text,
	`last_uid` integer DEFAULT 0 NOT NULL,
	`last_sync_at` integer,
	`last_error` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_email_unique` ON `accounts` (`email`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account_id` integer NOT NULL,
	`uid` integer NOT NULL,
	`mailbox` text DEFAULT 'INBOX' NOT NULL,
	`message_id` text,
	`in_reply_to` text,
	`references` text,
	`from_name` text,
	`from_address` text DEFAULT '' NOT NULL,
	`to_text` text,
	`cc_text` text,
	`reply_to` text,
	`subject` text DEFAULT '' NOT NULL,
	`snippet` text DEFAULT '' NOT NULL,
	`text` text,
	`html` text,
	`date` integer NOT NULL,
	`seen` integer DEFAULT false NOT NULL,
	`flagged` integer DEFAULT false NOT NULL,
	`has_attachments` integer DEFAULT false NOT NULL,
	`unsubscribe` text,
	`ai_status` text DEFAULT 'pending' NOT NULL,
	`ai_error` text,
	`category` text,
	`source_name` text,
	`source_type` text,
	`source_domain` text,
	`summary` text,
	`key_points` text,
	`action_items` text,
	`importance` integer,
	`is_ad` integer,
	`analyzed_at` integer,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `messages_account_uid` ON `messages` (`account_id`,`mailbox`,`uid`);--> statement-breakpoint
CREATE INDEX `messages_date` ON `messages` (`date`);--> statement-breakpoint
CREATE INDEX `messages_from` ON `messages` (`from_address`);--> statement-breakpoint
CREATE INDEX `messages_ai_status` ON `messages` (`ai_status`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `unsubscribe_jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sender_address` text NOT NULL,
	`sender_name` text,
	`message_id` integer,
	`account_id` integer,
	`status` text DEFAULT 'queued' NOT NULL,
	`method` text,
	`steps` text DEFAULT '[]' NOT NULL,
	`error` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`finished_at` integer,
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `unsub_sender` ON `unsubscribe_jobs` (`sender_address`);