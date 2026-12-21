CREATE TABLE `derived_state` (
	`name` text PRIMARY KEY NOT NULL,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `exercise_session_stat` (
	`workout_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`day_key` text NOT NULL,
	`started_at` integer NOT NULL,
	`best_e1rm_kg` real,
	`best_e1rm_brzycki_kg` real,
	`top_load_kg` real,
	`top_reps` integer,
	`volume_kg` real,
	`hard_sets` integer NOT NULL,
	`working_sets` integer NOT NULL,
	`best_duration_s` integer,
	`total_distance_m` real,
	PRIMARY KEY(`workout_id`, `exercise_id`)
);
--> statement-breakpoint
CREATE INDEX `exercise_session_stat_exercise_idx` ON `exercise_session_stat` (`exercise_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `muscle_week_volume` (
	`week_key` text NOT NULL,
	`muscle` text NOT NULL,
	`hard_sets` real NOT NULL,
	PRIMARY KEY(`week_key`, `muscle`)
);
--> statement-breakpoint
CREATE TABLE `personal_record` (
	`id` text PRIMARY KEY NOT NULL,
	`exercise_id` text NOT NULL,
	`workout_id` text NOT NULL,
	`set_entry_id` text,
	`kind` text NOT NULL,
	`value` real NOT NULL,
	`previous_value` real NOT NULL,
	`load_kg` real,
	`reps` integer,
	`achieved_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `personal_record_exercise_idx` ON `personal_record` (`exercise_id`,`achieved_at`);--> statement-breakpoint
CREATE INDEX `personal_record_workout_idx` ON `personal_record` (`workout_id`);--> statement-breakpoint
ALTER TABLE `settings` ADD `progression_upper_kg` real DEFAULT 2.5 NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `progression_lower_kg` real DEFAULT 5 NOT NULL;