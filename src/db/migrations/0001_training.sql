CREATE TABLE `exercise` (
	`id` text PRIMARY KEY NOT NULL,
	`seed_key` text,
	`name` text,
	`equipment` text NOT NULL,
	`movement_pattern` text NOT NULL,
	`load_type` text NOT NULL,
	`body_region` text NOT NULL,
	`default_rest_s` integer,
	`increment_kg` real,
	`is_custom` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exercise_seed_key_idx` ON `exercise` (`seed_key`);--> statement-breakpoint
CREATE TABLE `exercise_muscle` (
	`id` text PRIMARY KEY NOT NULL,
	`exercise_id` text NOT NULL,
	`muscle` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercise`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `exercise_muscle_exercise_idx` ON `exercise_muscle` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `routine` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`notes` text,
	`position` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE TABLE `routine_exercise` (
	`id` text PRIMARY KEY NOT NULL,
	`routine_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`superset_group` text,
	`target_sets` integer NOT NULL,
	`rep_min` integer,
	`rep_max` integer,
	`rest_s` integer,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`routine_id`) REFERENCES `routine`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercise`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `routine_exercise_routine_idx` ON `routine_exercise` (`routine_id`);--> statement-breakpoint
CREATE TABLE `set_entry` (
	`id` text PRIMARY KEY NOT NULL,
	`workout_exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`set_type` text NOT NULL,
	`load_kg` real,
	`reps` integer,
	`rir` real,
	`rpe` real,
	`duration_s` integer,
	`distance_m` real,
	`completed_at` integer NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`workout_exercise_id`) REFERENCES `workout_exercise`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `set_entry_workout_exercise_idx` ON `set_entry` (`workout_exercise_id`);--> statement-breakpoint
CREATE TABLE `workout` (
	`id` text PRIMARY KEY NOT NULL,
	`routine_id` text,
	`title` text,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`tz_offset_min` integer NOT NULL,
	`day_key` text NOT NULL,
	`bodyweight_kg` real,
	`notes` text,
	`rest_started_at` integer,
	`rest_duration_s` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`routine_id`) REFERENCES `routine`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `workout_day_idx` ON `workout` (`day_key`);--> statement-breakpoint
CREATE INDEX `workout_started_idx` ON `workout` (`started_at`);--> statement-breakpoint
CREATE TABLE `workout_exercise` (
	`id` text PRIMARY KEY NOT NULL,
	`workout_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`superset_group` text,
	`target_sets` integer,
	`rep_min` integer,
	`rep_max` integer,
	`rest_s` integer,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`workout_id`) REFERENCES `workout`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercise`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `workout_exercise_workout_idx` ON `workout_exercise` (`workout_id`);--> statement-breakpoint
CREATE INDEX `workout_exercise_exercise_idx` ON `workout_exercise` (`exercise_id`);--> statement-breakpoint
ALTER TABLE `settings` ADD `effort_scale` text DEFAULT 'rir' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `bar_kg` real DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `plates_kg` text DEFAULT '[25,20,15,10,5,2.5,1.25]' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `rest_compound_s` integer DEFAULT 120 NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `rest_isolation_s` integer DEFAULT 90 NOT NULL;