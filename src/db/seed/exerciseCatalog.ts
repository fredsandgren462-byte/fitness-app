/**
 * The built-in exercise library. Names live in i18n (`exercises:<key>`); muscles follow standard
 * anatomy (primary = main mover, secondary = assists; secondary counts ½ in Phase 2B volume).
 * Keys are stable ids: never rename one (stored as `ex_<key>`).
 */
import type {
  BodyRegion,
  Equipment,
  LoadType,
  MovementPattern,
  Muscle,
} from '@/domain/training/types';

export interface CatalogExercise {
  key: string;
  equipment: Equipment;
  pattern: MovementPattern;
  loadType: LoadType;
  region: BodyRegion;
  primary: readonly Muscle[];
  secondary: readonly Muscle[];
}

type Row = [string, Equipment, MovementPattern, LoadType, BodyRegion, Muscle[], Muscle[]];

// prettier-ignore
const ROWS: Row[] = [
  ['barbell_bench_press', 'barbell', 'push_h', 'external', 'upper', ['chest'], ['front_delts', 'triceps']],
  ['incline_barbell_bench_press', 'barbell', 'push_h', 'external', 'upper', ['chest'], ['front_delts', 'triceps']],
  ['decline_barbell_bench_press', 'barbell', 'push_h', 'external', 'upper', ['chest'], ['triceps', 'front_delts']],
  ['close_grip_bench_press', 'barbell', 'push_h', 'external', 'upper', ['triceps'], ['chest', 'front_delts']],
  ['dumbbell_bench_press', 'dumbbell', 'push_h', 'external', 'upper', ['chest'], ['front_delts', 'triceps']],
  ['incline_dumbbell_press', 'dumbbell', 'push_h', 'external', 'upper', ['chest'], ['front_delts', 'triceps']],
  ['machine_chest_press', 'machine', 'push_h', 'external', 'upper', ['chest'], ['front_delts', 'triceps']],
  ['smith_bench_press', 'smith_machine', 'push_h', 'external', 'upper', ['chest'], ['front_delts', 'triceps']],
  ['push_up', 'bodyweight', 'push_h', 'bodyweight_plus', 'upper', ['chest'], ['front_delts', 'triceps', 'abs']],
  ['dip', 'bodyweight', 'push_v', 'bodyweight_plus', 'upper', ['chest', 'triceps'], ['front_delts']],
  ['assisted_dip', 'machine', 'push_v', 'assisted', 'upper', ['chest', 'triceps'], ['front_delts']],
  ['dumbbell_fly', 'dumbbell', 'isolation', 'external', 'upper', ['chest'], ['front_delts']],
  ['cable_fly', 'cable', 'isolation', 'external', 'upper', ['chest'], ['front_delts']],
  ['pec_deck', 'machine', 'isolation', 'external', 'upper', ['chest'], ['front_delts']],
  ['overhead_press', 'barbell', 'push_v', 'external', 'upper', ['front_delts'], ['side_delts', 'triceps', 'upper_back']],
  ['dumbbell_shoulder_press', 'dumbbell', 'push_v', 'external', 'upper', ['front_delts'], ['side_delts', 'triceps']],
  ['machine_shoulder_press', 'machine', 'push_v', 'external', 'upper', ['front_delts'], ['side_delts', 'triceps']],
  ['arnold_press', 'dumbbell', 'push_v', 'external', 'upper', ['front_delts'], ['side_delts', 'triceps']],
  ['push_press', 'barbell', 'push_v', 'external', 'full', ['front_delts'], ['triceps', 'quads', 'glutes']],
  ['lateral_raise', 'dumbbell', 'isolation', 'external', 'upper', ['side_delts'], ['traps']],
  ['cable_lateral_raise', 'cable', 'isolation', 'external', 'upper', ['side_delts'], ['traps']],
  ['machine_lateral_raise', 'machine', 'isolation', 'external', 'upper', ['side_delts'], []],
  ['front_raise', 'dumbbell', 'isolation', 'external', 'upper', ['front_delts'], []],
  ['rear_delt_fly', 'dumbbell', 'isolation', 'external', 'upper', ['rear_delts'], ['upper_back']],
  ['reverse_pec_deck', 'machine', 'isolation', 'external', 'upper', ['rear_delts'], ['upper_back']],
  ['face_pull', 'cable', 'pull_h', 'external', 'upper', ['rear_delts'], ['upper_back', 'traps']],
  ['upright_row', 'barbell', 'pull_v', 'external', 'upper', ['side_delts'], ['traps', 'biceps']],
  ['barbell_shrug', 'barbell', 'isolation', 'external', 'upper', ['traps'], ['forearms']],
  ['dumbbell_shrug', 'dumbbell', 'isolation', 'external', 'upper', ['traps'], ['forearms']],
  ['pull_up', 'bodyweight', 'pull_v', 'bodyweight_plus', 'upper', ['lats'], ['biceps', 'upper_back']],
  ['chin_up', 'bodyweight', 'pull_v', 'bodyweight_plus', 'upper', ['lats', 'biceps'], ['upper_back']],
  ['assisted_pull_up', 'machine', 'pull_v', 'assisted', 'upper', ['lats'], ['biceps', 'upper_back']],
  ['lat_pulldown', 'cable', 'pull_v', 'external', 'upper', ['lats'], ['biceps', 'upper_back']],
  ['close_grip_lat_pulldown', 'cable', 'pull_v', 'external', 'upper', ['lats'], ['biceps', 'upper_back']],
  ['straight_arm_pulldown', 'cable', 'isolation', 'external', 'upper', ['lats'], ['triceps']],
  ['barbell_row', 'barbell', 'pull_h', 'external', 'upper', ['upper_back', 'lats'], ['biceps', 'rear_delts', 'lower_back']],
  ['pendlay_row', 'barbell', 'pull_h', 'external', 'upper', ['upper_back', 'lats'], ['biceps', 'rear_delts', 'lower_back']],
  ['dumbbell_row', 'dumbbell', 'pull_h', 'external', 'upper', ['lats', 'upper_back'], ['biceps', 'rear_delts']],
  ['seated_cable_row', 'cable', 'pull_h', 'external', 'upper', ['upper_back', 'lats'], ['biceps', 'rear_delts']],
  ['chest_supported_row', 'dumbbell', 'pull_h', 'external', 'upper', ['upper_back', 'lats'], ['biceps', 'rear_delts']],
  ['t_bar_row', 'barbell', 'pull_h', 'external', 'upper', ['upper_back', 'lats'], ['biceps', 'rear_delts', 'lower_back']],
  ['machine_row', 'machine', 'pull_h', 'external', 'upper', ['upper_back', 'lats'], ['biceps', 'rear_delts']],
  ['inverted_row', 'bodyweight', 'pull_h', 'bodyweight_plus', 'upper', ['upper_back', 'lats'], ['biceps', 'rear_delts']],
  ['back_extension', 'bodyweight', 'hinge', 'bodyweight_plus', 'lower', ['lower_back'], ['glutes', 'hamstrings']],
  ['back_squat', 'barbell', 'squat', 'external', 'lower', ['quads', 'glutes'], ['adductors', 'lower_back']],
  ['front_squat', 'barbell', 'squat', 'external', 'lower', ['quads'], ['glutes', 'upper_back', 'abs']],
  ['goblet_squat', 'dumbbell', 'squat', 'external', 'lower', ['quads', 'glutes'], ['adductors', 'abs']],
  ['hack_squat', 'machine', 'squat', 'external', 'lower', ['quads'], ['glutes']],
  ['leg_press', 'machine', 'squat', 'external', 'lower', ['quads', 'glutes'], ['adductors']],
  ['smith_squat', 'smith_machine', 'squat', 'external', 'lower', ['quads', 'glutes'], ['adductors']],
  ['bulgarian_split_squat', 'dumbbell', 'lunge', 'external', 'lower', ['quads', 'glutes'], ['adductors']],
  ['walking_lunge', 'dumbbell', 'lunge', 'external', 'lower', ['quads', 'glutes'], ['adductors', 'hamstrings']],
  ['reverse_lunge', 'dumbbell', 'lunge', 'external', 'lower', ['quads', 'glutes'], ['adductors']],
  ['step_up', 'dumbbell', 'lunge', 'external', 'lower', ['quads', 'glutes'], ['hamstrings']],
  ['leg_extension', 'machine', 'isolation', 'external', 'lower', ['quads'], []],
  ['deadlift', 'barbell', 'hinge', 'external', 'full', ['glutes', 'hamstrings', 'lower_back'], ['quads', 'traps', 'upper_back', 'forearms']],
  ['sumo_deadlift', 'barbell', 'hinge', 'external', 'full', ['glutes', 'quads', 'adductors'], ['hamstrings', 'lower_back', 'traps']],
  ['romanian_deadlift', 'barbell', 'hinge', 'external', 'lower', ['hamstrings', 'glutes'], ['lower_back', 'forearms']],
  ['dumbbell_romanian_deadlift', 'dumbbell', 'hinge', 'external', 'lower', ['hamstrings', 'glutes'], ['lower_back']],
  ['trap_bar_deadlift', 'trap_bar', 'hinge', 'external', 'full', ['glutes', 'quads', 'hamstrings'], ['lower_back', 'traps']],
  ['good_morning', 'barbell', 'hinge', 'external', 'lower', ['hamstrings', 'lower_back'], ['glutes']],
  ['hip_thrust', 'barbell', 'hinge', 'external', 'lower', ['glutes'], ['hamstrings']],
  ['glute_bridge', 'bodyweight', 'hinge', 'bodyweight_plus', 'lower', ['glutes'], ['hamstrings']],
  ['lying_leg_curl', 'machine', 'isolation', 'external', 'lower', ['hamstrings'], ['calves']],
  ['seated_leg_curl', 'machine', 'isolation', 'external', 'lower', ['hamstrings'], []],
  ['nordic_curl', 'bodyweight', 'isolation', 'bodyweight_plus', 'lower', ['hamstrings'], ['glutes']],
  ['kettlebell_swing', 'kettlebell', 'hinge', 'external', 'full', ['glutes', 'hamstrings'], ['lower_back', 'abs']],
  ['hip_adduction', 'machine', 'isolation', 'external', 'lower', ['adductors'], []],
  ['hip_abduction', 'machine', 'isolation', 'external', 'lower', ['glutes'], []],
  ['standing_calf_raise', 'machine', 'isolation', 'external', 'lower', ['calves'], []],
  ['seated_calf_raise', 'machine', 'isolation', 'external', 'lower', ['calves'], []],
  ['leg_press_calf_raise', 'machine', 'isolation', 'external', 'lower', ['calves'], []],
  ['barbell_curl', 'barbell', 'isolation', 'external', 'upper', ['biceps'], ['forearms']],
  ['ez_bar_curl', 'ez_bar', 'isolation', 'external', 'upper', ['biceps'], ['forearms']],
  ['dumbbell_curl', 'dumbbell', 'isolation', 'external', 'upper', ['biceps'], ['forearms']],
  ['hammer_curl', 'dumbbell', 'isolation', 'external', 'upper', ['biceps', 'forearms'], []],
  ['incline_dumbbell_curl', 'dumbbell', 'isolation', 'external', 'upper', ['biceps'], []],
  ['preacher_curl', 'ez_bar', 'isolation', 'external', 'upper', ['biceps'], []],
  ['cable_curl', 'cable', 'isolation', 'external', 'upper', ['biceps'], ['forearms']],
  ['triceps_pushdown', 'cable', 'isolation', 'external', 'upper', ['triceps'], []],
  ['overhead_triceps_extension', 'cable', 'isolation', 'external', 'upper', ['triceps'], []],
  ['dumbbell_overhead_triceps_extension', 'dumbbell', 'isolation', 'external', 'upper', ['triceps'], []],
  ['skull_crusher', 'ez_bar', 'isolation', 'external', 'upper', ['triceps'], []],
  ['wrist_curl', 'barbell', 'isolation', 'external', 'upper', ['forearms'], []],
  ['plank', 'bodyweight', 'core', 'time', 'core', ['abs'], ['obliques']],
  ['side_plank', 'bodyweight', 'core', 'time', 'core', ['obliques'], ['abs']],
  ['hanging_leg_raise', 'bodyweight', 'core', 'bodyweight_plus', 'core', ['abs'], ['obliques']],
  ['cable_crunch', 'cable', 'core', 'external', 'core', ['abs'], []],
  ['crunch', 'bodyweight', 'core', 'bodyweight_plus', 'core', ['abs'], []],
  ['ab_wheel_rollout', 'other', 'core', 'bodyweight_plus', 'core', ['abs'], ['lats']],
  ['pallof_press', 'cable', 'core', 'external', 'core', ['obliques'], ['abs']],
  ['russian_twist', 'bodyweight', 'core', 'bodyweight_plus', 'core', ['obliques'], ['abs']],
  ['dead_bug', 'bodyweight', 'core', 'bodyweight_plus', 'core', ['abs'], []],
  ['power_clean', 'barbell', 'hinge', 'external', 'full', ['glutes', 'hamstrings', 'quads', 'traps'], ['upper_back', 'calves']],
  ['running', 'other', 'cardio', 'distance_time', 'full', [], []],
  ['treadmill', 'cardio_machine', 'cardio', 'distance_time', 'full', [], []],
  ['walking', 'other', 'cardio', 'distance_time', 'full', [], []],
  ['cycling', 'other', 'cardio', 'distance_time', 'full', [], []],
  ['stationary_bike', 'cardio_machine', 'cardio', 'distance_time', 'full', [], []],
  ['rowing_machine', 'cardio_machine', 'cardio', 'distance_time', 'full', [], []],
  ['swimming', 'other', 'cardio', 'distance_time', 'full', [], []],
  ['elliptical', 'cardio_machine', 'cardio', 'time', 'full', [], []],
  ['stair_climber', 'cardio_machine', 'cardio', 'time', 'full', [], []],
  ['jump_rope', 'other', 'cardio', 'time', 'full', [], []],
];

export const EXERCISE_CATALOG: readonly CatalogExercise[] = ROWS.map(
  ([key, equipment, pattern, loadType, region, primary, secondary]) => ({
    key,
    equipment,
    pattern,
    loadType,
    region,
    primary,
    secondary,
  }),
);

export const seededExerciseId = (key: string) => `ex_${key}`;
