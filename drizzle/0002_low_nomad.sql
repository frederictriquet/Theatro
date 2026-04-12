CREATE TABLE `comedians` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`age_range` text,
	`physique` text,
	`preferred_roles` text,
	`training` text,
	`notes` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE TABLE `distributions` (
	`id` text PRIMARY KEY NOT NULL,
	`comedian_id` text NOT NULL,
	`project_id` text NOT NULL,
	`character_id` text,
	`status` text DEFAULT 'envisagé' NOT NULL,
	`notes` text,
	`created_at` integer,
	FOREIGN KEY (`comedian_id`) REFERENCES `comedians`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON UPDATE no action ON DELETE set null
);
