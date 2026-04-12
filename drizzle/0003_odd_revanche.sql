CREATE TABLE `cues` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`scene_id` text NOT NULL,
	`script_block_id` text NOT NULL,
	`type` text DEFAULT 'LX' NOT NULL,
	`number` text DEFAULT '' NOT NULL,
	`description` text,
	`notes` text,
	`has_standby` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'à vérifier' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` integer,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`scene_id`) REFERENCES `scenes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`script_block_id`) REFERENCES `script_blocks`(`id`) ON UPDATE no action ON DELETE cascade
);
