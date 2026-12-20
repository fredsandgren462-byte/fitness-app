import { integer, text } from 'drizzle-orm/sqlite-core';

/** Primary key: UUID v4 string. */
export const idColumn = () => text('id').primaryKey();

/**
 * Columns every user record carries so a future sync can merge by id + updated_at.
 * Times are UTC epoch milliseconds. deleted_at = null means the row is live (soft delete).
 */
export const syncColumns = () => ({
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
});
