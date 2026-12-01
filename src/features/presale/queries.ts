import "server-only";

import { and, asc, desc, eq, gte, sql } from "drizzle-orm";

import { db } from "@/server/db";
import { cashDelta, debtDelta } from "@/server/db/expressions";
import {
  customers,
  deliveries,
  financeAccounts,
  financeEntries,
  orders,
  userCustomers,
  userStores,
  users,
} from "@/server/db/schema";

/**
 * „პრისეილები“ (super admin): what each presale user of the store is working on.
 * "Their" operations and orders are the ones they created; "their" ობიექტები are the ones on their
 * list (`user_customers`).
 */
export async function listPresalers(storeId: number, today: string) {
  const people = await db
    .select({ id: users.id, name: users.name, email: users.email, isActive: users.isActive, lastLoginAt: users.lastLoginAt })
    .from(users)
    .innerJoin(userStores, and(eq(userStores.userId, users.id), eq(userStores.storeId, storeId)))
    .where(eq(users.role, "presale"))
    .orderBy(desc(users.isActive), asc(users.name), asc(users.email));
  if (people.length === 0) return [];

  const debts = db
    .select({ customerId: deliveries.customerId, debt: sql<string>`sum(${debtDelta})`.as("debt") })
    .from(deliveries)
    .where(eq(deliveries.storeId, storeId))
    .groupBy(deliveries.customerId)
    .as("debts");
  const monthStart = `${today.slice(0, 7)}-01`;
  const isSale = sql`${deliveries.kind} = 'delivery'`;
  const [customerStats, books, sales, openOrders] = await Promise.all([
    db
      .select({
        userId: userCustomers.userId,
        customers: sql<number>`count(*)::int`,
        added: sql<number>`(count(*) filter (where ${customers.createdById} = ${userCustomers.userId}))::int`,
        receivable: sql<string>`coalesce(sum(${debts.debt}) filter (where ${debts.debt} > 0), 0)`,
      })
      .from(userCustomers)
      .innerJoin(customers, eq(customers.id, userCustomers.customerId))
      .leftJoin(debts, eq(debts.customerId, customers.id))
      .where(and(eq(customers.storeId, storeId), eq(customers.isArchived, false)))
      .groupBy(userCustomers.userId),
    db
      .select({
        userId: financeAccounts.ownerUserId,
        accountId: financeAccounts.id,
        balance: sql<string>`coalesce(sum(${cashDelta}), 0)`,
      })
      .from(financeAccounts)
      .leftJoin(financeEntries, eq(financeEntries.accountId, financeAccounts.id))
      .where(and(eq(financeAccounts.storeId, storeId), sql`${financeAccounts.ownerUserId} is not null`))
      .groupBy(financeAccounts.id),
    db
      .select({
        userId: deliveries.createdById,
        todayCount: sql<number>`(count(*) filter (where ${isSale} and ${deliveries.deliveryDate} = ${today}))::int`,
        todayTotal: sql<string>`coalesce(sum(${deliveries.totalAmount}) filter (where ${isSale} and ${deliveries.deliveryDate} = ${today}), 0)`,
        todayPaid: sql<string>`coalesce(sum(${deliveries.paidAmount}) filter (where ${isSale} and ${deliveries.deliveryDate} = ${today}), 0)`,
        monthTotal: sql<string>`coalesce(sum(${deliveries.totalAmount}) filter (where ${isSale} and ${deliveries.deliveryDate} >= ${monthStart}), 0)`,
        lastDate: sql<string | null>`max(${deliveries.deliveryDate})`,
      })
      .from(deliveries)
      .where(eq(deliveries.storeId, storeId))
      .groupBy(deliveries.createdById),
    db
      .select({ userId: orders.createdById, n: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(eq(orders.storeId, storeId), eq(orders.status, "open")))
      .groupBy(orders.createdById),
  ]);

  const by = <T extends { userId: number | null }>(rows: T[]) => new Map(rows.map((r) => [r.userId, r]));
  const c = by(customerStats);
  const b = by(books);
  const s = by(sales);
  const o = by(openOrders);
  return people.map((p) => ({
    ...p,
    label: p.name || p.email,
    customers: c.get(p.id)?.customers ?? 0,
    addedCustomers: c.get(p.id)?.added ?? 0,
    receivable: c.get(p.id)?.receivable ?? "0",
    accountId: b.get(p.id)?.accountId ?? null,
    balance: b.get(p.id)?.balance ?? "0",
    todayCount: s.get(p.id)?.todayCount ?? 0,
    todayTotal: s.get(p.id)?.todayTotal ?? "0",
    todayPaid: s.get(p.id)?.todayPaid ?? "0",
    monthTotal: s.get(p.id)?.monthTotal ?? "0",
    lastDate: s.get(p.id)?.lastDate ?? null,
    openOrders: o.get(p.id)?.n ?? 0,
  }));
}

export type Presaler = Awaited<ReturnType<typeof listPresalers>>[number];

const ROW_LIMIT = 200;

/** Operations the presale user created in the store since `from` (null = all), newest first. */
export async function listPresalerOperations(storeId: number, userId: number, from: string | null) {
  const where = and(
    eq(deliveries.storeId, storeId),
    eq(deliveries.createdById, userId),
    from ? gte(deliveries.deliveryDate, from) : undefined,
  );
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        id: deliveries.id,
        number: deliveries.number,
        kind: deliveries.kind,
        date: deliveries.deliveryDate,
        total: deliveries.totalAmount,
        paid: deliveries.paidAmount,
        method: deliveries.paymentMethod,
        comment: deliveries.comment,
        customerId: customers.id,
        customerName: customers.name,
      })
      .from(deliveries)
      .innerJoin(customers, eq(customers.id, deliveries.customerId))
      .where(where)
      .orderBy(desc(deliveries.id))
      .limit(ROW_LIMIT),
    db
      .select({
        count: sql<number>`count(*)::int`,
        total: sql<string>`coalesce(sum(${deliveries.totalAmount}), 0)`,
        paid: sql<string>`coalesce(sum(${deliveries.paidAmount}), 0)`,
      })
      .from(deliveries)
      .where(where),
  ]);
  return { rows, ...totals, limit: ROW_LIMIT };
}

/** Open orders the presale user created in the store, newest first. */
export async function listPresalerOpenOrders(storeId: number, userId: number) {
  return db
    .select({
      id: orders.id,
      number: orders.number,
      date: orders.orderDate,
      total: orders.totalAmount,
      comment: orders.comment,
      customerId: customers.id,
      customerName: customers.name,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(and(eq(orders.storeId, storeId), eq(orders.createdById, userId), eq(orders.status, "open")))
    .orderBy(desc(orders.id))
    .limit(ROW_LIMIT);
}
