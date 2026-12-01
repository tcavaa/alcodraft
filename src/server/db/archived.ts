import "server-only";

import { and, count, eq, type SQL } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";

import { db } from "./index";

/** Active / trash counts of a store's customers, products, suppliers or employees (the list tabs). */
export async function countByArchived(
  table: PgTable & { storeId: AnyPgColumn; isArchived: AnyPgColumn },
  storeId: number,
  extra?: SQL,
): Promise<{ active: number; archived: number }> {
  const rows = await db
    .select({ archived: table.isArchived, n: count() })
    .from(table)
    .where(and(eq(table.storeId, storeId), extra))
    .groupBy(table.isArchived);
  return { active: rows.find((r) => !r.archived)?.n ?? 0, archived: rows.find((r) => r.archived)?.n ?? 0 };
}
