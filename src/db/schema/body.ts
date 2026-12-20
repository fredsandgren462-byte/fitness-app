import { index, integer, real, text, sqliteTable } from 'drizzle-orm/sqlite-core';
import { idColumn, syncColumns } from './common';

export const weightEntry = sqliteTable(
  'weight_entry',
  {
    id: idColumn(),
    measuredAt: integer('measured_at').notNull(),
    tzOffsetMin: integer('tz_offset_min').notNull(),
    dayKey: text('day_key').notNull(),
    weightKg: real('weight_kg').notNull(),
    note: text('note'),
    ...syncColumns(),
  },
  (t) => [index('weight_entry_day_idx').on(t.dayKey)],
);
