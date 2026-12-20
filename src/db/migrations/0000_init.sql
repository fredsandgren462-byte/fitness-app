CREATE TABLE `profile` (
	`id` text PRIMARY KEY NOT NULL,
	`sex` text NOT NULL,
	`birth_year` integer NOT NULL,
	`height_cm` real NOT NULL,
	`activity_level` text NOT NULL,
	`goal` text NOT NULL,
	`rate_pct_per_week` real NOT NULL,
	`experience` text NOT NULL,
	`diet_tags` text NOT NULL,
	`time_zone` text NOT NULL,
	`onboarded_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` text PRIMARY KEY NOT NULL,
	`locale` text,
	`theme` text NOT NULL,
	`day_boundary_min` integer NOT NULL,
	`week_starts_on` integer NOT NULL,
	`protein_g_per_kg` real NOT NULL,
	`fat_pct` real NOT NULL,
	`allow_below_bmr` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE TABLE `target` (
	`id` text PRIMARY KEY NOT NULL,
	`effective_day_key` text NOT NULL,
	`kcal` real NOT NULL,
	`protein_g` real NOT NULL,
	`fat_g` real NOT NULL,
	`carbs_g` real NOT NULL,
	`fibre_g` real,
	`source` text NOT NULL,
	`bmr_kcal` real NOT NULL,
	`tdee_kcal` real NOT NULL,
	`explanation` text NOT NULL,
	`below_bmr_override` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `target_effective_day_idx` ON `target` (`effective_day_key`);--> statement-breakpoint
CREATE TABLE `weight_entry` (
	`id` text PRIMARY KEY NOT NULL,
	`measured_at` integer NOT NULL,
	`tz_offset_min` integer NOT NULL,
	`day_key` text NOT NULL,
	`weight_kg` real NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `weight_entry_day_idx` ON `weight_entry` (`day_key`);