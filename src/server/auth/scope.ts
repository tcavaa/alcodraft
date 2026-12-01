import "server-only";

import { and, eq, inArray, type SQL } from "drizzle-orm";
import { notFound } from "next/navigation";

import { ActionError } from "@/server/action";
import { db, type DbOrTx } from "@/server/db";
import { customers, deliveries, orders, userCustomers } from "@/server/db/schema";

import type { SessionUser } from "./session";

type Viewer = Pick<SessionUser, "id" | "role">;

/**
 * What a presale user may see: only the ობიექტები given to them (`user_customers`, which also holds
 * the ones they created). Everyone else sees everything in the stores they can open.
 *
 * Returns a condition on `customers.id` for list queries that select from or join `customers`,
 * or `undefined` when the viewer is not limited.
 */
export function customerScope(viewer: Viewer): SQL | undefined {
  if (viewer.role !== "presale") return undefined;
  return inArray(
    customers.id,
    db.select({ id: userCustomers.customerId }).from(userCustomers).where(eq(userCustomers.userId, viewer.id)),
  );
}

export async function canSeeCustomer(viewer: Viewer, customerId: number, dbx: DbOrTx = db): Promise<boolean> {
  if (viewer.role !== "presale") return true;
  const [row] = await dbx
    .select({ id: userCustomers.customerId })
    .from(userCustomers)
    .where(and(eq(userCustomers.userId, viewer.id), eq(userCustomers.customerId, customerId)))
    .limit(1);
  return Boolean(row);
}

/** Pages: 404 for an ობიექტი outside the presale user's list. */
export async function requireCustomerVisible(viewer: Viewer, customerId: number): Promise<void> {
  if (!(await canSeeCustomer(viewer, customerId))) notFound();
}

const DENIED = "ამ ობიექტზე წვდომა არ გაქვთ.";

/** Actions: refuses an ობიექტი outside the presale user's list. */
export async function assertCustomerAccess(viewer: Viewer, customerId: number): Promise<void> {
  if (!(await canSeeCustomer(viewer, customerId))) throw new ActionError(DENIED);
}

/** Actions on an operation: its ობიექტი must be in the presale user's list. */
export async function assertDeliveryAccess(viewer: Viewer, storeId: number, deliveryId: number): Promise<void> {
  if (viewer.role !== "presale") return;
  const [row] = await db
    .select({ customerId: deliveries.customerId })
    .from(deliveries)
    .where(and(eq(deliveries.id, deliveryId), eq(deliveries.storeId, storeId)));
  if (!row || !(await canSeeCustomer(viewer, row.customerId))) throw new ActionError(DENIED);
}

/** Actions on an order: its ობიექტი must be in the presale user's list. */
export async function assertOrderAccess(viewer: Viewer, storeId: number, orderId: number): Promise<void> {
  if (viewer.role !== "presale") return;
  const [row] = await db
    .select({ customerId: orders.customerId })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));
  if (!row || !(await canSeeCustomer(viewer, row.customerId))) throw new ActionError(DENIED);
}
