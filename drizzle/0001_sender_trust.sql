ALTER TABLE `messages` ADD `answered` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `sender_auth` text;