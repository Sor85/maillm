ALTER TABLE `messages` ADD `attention` integer;--> statement-breakpoint
ALTER TABLE `messages` ADD `attention_reason` text;--> statement-breakpoint
ALTER TABLE `messages` ADD `done_at` integer;--> statement-breakpoint
ALTER TABLE `messages` ADD `snooze_until` integer;--> statement-breakpoint
CREATE INDEX `messages_attention` ON `messages` (`attention`);