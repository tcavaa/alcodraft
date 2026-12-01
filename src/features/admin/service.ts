import "server-only";

import { and, eq, inArray, ne, sql } from "drizzle-orm";

import { ActionError } from "@/server/action";
import { audit } from "@/server/audit";
import { hashPassword } from "@/server/auth/password";
import type { Tx } from "@/server/db";
import {
  customers,
  deliveries,
  employees,
  financeAccounts,
  financeEntries,
  orders,
  products,
  sessions,
  stockReceipts,
  stores,
  suppliers,
  userCustomers,
  userStores,
  users,
} from "@/server/db/schema";

import { OTHER_SUPPLIER } from "../catalog/service";
import { CUSTOMER_RETURNS_SUPPLIER } from "../sales/service";

// ── Stores ──────────────────────────────────────────────────────────────────

/** A new store gets everything the old copy-pasted table sets had, plus a cash book. */
export async function createStore(tx: Tx, actorId: number, input: { name: string }) {
  const [{ maxOrder }] = await tx
    .select({ maxOrder: sql<number>`coalesce(max(${stores.sortOrder}), 0)::int` })
    .from(stores);
  const [store] = await tx
    .insert(stores)
    .values({ name: input.name, sortOrder: maxOrder + 1 })
    .returning({ id: stores.id });
  await tx.insert(financeAccounts).values({ storeId: store.id, name: "ფინანსები", isDefault: true });
  await tx.insert(suppliers).values([
    { storeId: store.id, name: CUSTOMER_RETURNS_SUPPLIER, isCustomerReturns: true },
    { storeId: store.id, name: OTHER_SUPPLIER, isReturns: true },
  ]);
  await audit(tx, {
    storeId: store.id,
    userId: actorId,
    action: "store.create",
    entityType: "store",
    entityId: store.id,
    summary: `ახალი მაღაზია: ${input.name}`,
  });
  return store;
}

export async function updateStore(
  tx: Tx,
  actorId: number,
  storeId: number,
  input: { name: string; sortOrder: number; isArchived: boolean },
) {
  const [store] = await tx.select().from(stores).where(eq(stores.id, storeId)).for("update");
  if (!store) throw new ActionError("მაღაზია ვერ მოიძებნა.");
  await tx.update(stores).set(input).where(eq(stores.id, storeId));
  await audit(tx, {
    storeId,
    userId: actorId,
    action: "store.update",
    entityType: "store",
    entityId: storeId,
    summary:
      store.name !== input.name
        ? `${store.name} → ${input.name}`
        : store.isArchived !== input.isArchived
          ? `${input.name} ${input.isArchived ? "დაარქივდა" : "აღდგა"}`
          : `${input.name}: განახლდა`,
  });
}

/** Only an empty store can be deleted; anything with history must be archived. */
export async function deleteStore(tx: Tx, actorId: number, storeId: number) {
  const [store] = await tx.select().from(stores).where(eq(stores.id, storeId)).for("update");
  if (!store) throw new ActionError("მაღაზია ვერ მოიძებნა.");
  const checks = [
    { table: deliveries, column: deliveries.storeId, label: "ოპერაციები" },
    { table: orders, column: orders.storeId, label: "შეკვეთები" },
    { table: customers, column: customers.storeId, label: "ობიექტები" },
    { table: products, column: products.storeId, label: "პროდუქცია" },
    { table: suppliers, column: suppliers.storeId, label: "მომწოდებლები" },
    { table: stockReceipts, column: stockReceipts.storeId, label: "მიღებები" },
    { table: financeEntries, column: financeEntries.storeId, label: "სალაროს ჩანაწერები" },
    { table: employees, column: employees.storeId, label: "თანამშრომლები" },
  ] as const;
  const used: string[] = [];
  for (const c of checks) {
    const [row] = await tx.select({ one: sql`1` }).from(c.table).where(eq(c.column, storeId)).limit(1);
    if (row) used.push(c.label);
  }
  if (used.length) throw new ActionError(`მაღაზიას აქვს მონაცემები (${used.join(", ")}) — დაარქივეთ წაშლის ნაცვლად.`);
  await tx.delete(financeAccounts).where(eq(financeAccounts.storeId, storeId));
  await tx.delete(stores).where(eq(stores.id, storeId));
  await audit(tx, {
    userId: actorId,
    action: "store.delete",
    entityType: "store",
    entityId: storeId,
    summary: `წაიშალა მაღაზია: ${store.name}`,
  });
}

// ── Users ───────────────────────────────────────────────────────────────────

export interface UserInput {
  email: string;
  name: string;
  role: "super_admin" | "user" | "presale";
  isActive: boolean;
  storeIds: number[];
  /** Presale only: the ობიექტები the user may see (must be in `storeIds`). */
  customerIds: number[];
}

async function setUserStores(tx: Tx, userId: number, storeIds: number[]) {
  await tx.delete(userStores).where(eq(userStores.userId, userId));
  const ids = [...new Set(storeIds)];
  if (ids.length === 0) return;
  const existing = await tx.select({ id: stores.id }).from(stores).where(inArray(stores.id, ids));
  if (existing.length !== ids.length) throw new ActionError("ზოგიერთი მაღაზია ვერ მოიძებნა.");
  await tx.insert(userStores).values(ids.map((storeId) => ({ userId, storeId })));
}

/** Presale: replaces the list of ობიექტები the user may see. Every one must be in the user's stores. */
async function setUserCustomers(tx: Tx, userId: number, storeIds: number[], customerIds: number[]) {
  await tx.delete(userCustomers).where(eq(userCustomers.userId, userId));
  const ids = [...new Set(customerIds)];
  if (ids.length === 0) return;
  const found = storeIds.length
    ? await tx
        .select({ id: customers.id })
        .from(customers)
        .where(and(inArray(customers.id, ids), inArray(customers.storeId, storeIds)))
    : [];
  if (found.length !== ids.length) throw new ActionError("ზოგიერთი ობიექტი არ ეკუთვნის მონიშნულ მაღაზიებს.");
  await tx.insert(userCustomers).values(ids.map((customerId) => ({ userId, customerId })));
}

export const presaleAccountName = (user: { name: string; email: string }) => `პრისეილი — ${user.name || user.email}`;

/** A presale user's own cash book in each of their stores (kept, with its history, if access is removed later). */
async function ensurePresaleAccounts(tx: Tx, user: { id: number; name: string; email: string }, storeIds: number[]) {
  const ids = [...new Set(storeIds)];
  if (ids.length === 0) return;
  const existing = await tx
    .select({ storeId: financeAccounts.storeId })
    .from(financeAccounts)
    .where(and(eq(financeAccounts.ownerUserId, user.id), inArray(financeAccounts.storeId, ids)));
  const have = new Set(existing.map((r) => r.storeId));
  const missing = ids.filter((id) => !have.has(id));
  if (missing.length === 0) return;
  await tx
    .insert(financeAccounts)
    .values(missing.map((storeId) => ({ storeId, name: presaleAccountName(user), ownerUserId: user.id, sortOrder: 100 })));
}

/** Store access, and for presale users their ობიექტები and cash books. */
async function setUserAccess(tx: Tx, user: { id: number; name: string; email: string }, input: UserInput) {
  const storeIds = input.role === "super_admin" ? [] : input.storeIds;
  await setUserStores(tx, user.id, storeIds);
  await setUserCustomers(tx, user.id, storeIds, input.role === "presale" ? input.customerIds : []);
  if (input.role === "presale") await ensurePresaleAccounts(tx, user, storeIds);
}

async function assertEmailFree(tx: Tx, email: string, exceptId?: number) {
  const [row] = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, email), exceptId ? ne(users.id, exceptId) : undefined));
  if (row) throw new ActionError("ეს ელფოსტა უკვე გამოყენებულია.", { email: "ეს ელფოსტა უკვე გამოყენებულია." });
}

export async function createUser(tx: Tx, actorId: number, input: UserInput & { password: string }) {
  await assertEmailFree(tx, input.email);
  const [user] = await tx
    .insert(users)
    .values({
      email: input.email,
      name: input.name,
      role: input.role,
      isActive: input.isActive,
      passwordHash: await hashPassword(input.password),
      passwordScheme: "bcrypt",
      passwordChangedAt: new Date(),
    })
    .returning({ id: users.id });
  await setUserAccess(tx, { id: user.id, name: input.name, email: input.email }, input);
  await audit(tx, {
    userId: actorId,
    action: "user.create",
    entityType: "user",
    entityId: user.id,
    summary: `ახალი მომხმარებელი: ${input.email}`,
    details: { role: input.role, storeIds: input.storeIds, customers: input.role === "presale" ? input.customerIds.length : undefined },
  });
  return user;
}

async function lockUser(tx: Tx, userId: number) {
  const [row] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
  if (!row) throw new ActionError("მომხმარებელი ვერ მოიძებნა.");
  return row;
}

/** Keeps at least one active super admin, so nobody can lock everyone out. */
async function assertAnotherSuperAdmin(tx: Tx, userId: number) {
  const [row] = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "super_admin"), eq(users.isActive, true), ne(users.id, userId)))
    .limit(1);
  if (!row) throw new ActionError("სისტემაში უნდა დარჩეს მინიმუმ ერთი აქტიური სუპერ ადმინი.");
}

export async function updateUser(tx: Tx, actorId: number, userId: number, input: UserInput) {
  const user = await lockUser(tx, userId);
  await assertEmailFree(tx, input.email, userId);
  const losesSuper = user.role === "super_admin" && (input.role !== "super_admin" || !input.isActive);
  if (losesSuper) await assertAnotherSuperAdmin(tx, userId);
  await tx
    .update(users)
    .set({ email: input.email, name: input.name, role: input.role, isActive: input.isActive })
    .where(eq(users.id, userId));
  await setUserAccess(tx, { id: userId, name: input.name, email: input.email }, input);
  if (!input.isActive) await tx.delete(sessions).where(eq(sessions.userId, userId));
  await audit(tx, {
    userId: actorId,
    action: "user.update",
    entityType: "user",
    entityId: userId,
    summary: `${input.email}: ${input.isActive ? "განახლდა" : "გაითიშა"}`,
    details: {
      role: input.role,
      storeIds: input.storeIds,
      isActive: input.isActive,
      customers: input.role === "presale" ? input.customerIds.length : undefined,
    },
  });
}

export async function resetUserPassword(tx: Tx, actorId: number, userId: number, password: string) {
  const user = await lockUser(tx, userId);
  await tx
    .update(users)
    .set({ passwordHash: await hashPassword(password), passwordScheme: "bcrypt", passwordChangedAt: new Date() })
    .where(eq(users.id, userId));
  // Everyone using the old password is signed out.
  await tx.delete(sessions).where(eq(sessions.userId, userId));
  await audit(tx, {
    userId: actorId,
    action: "user.reset_password",
    entityType: "user",
    entityId: userId,
    summary: `${user.email}: პაროლი შეიცვალა`,
  });
}

export async function deleteUser(tx: Tx, actorId: number, userId: number) {
  if (userId === actorId) throw new ActionError("საკუთარი თავის წაშლა შეუძლებელია.");
  const user = await lockUser(tx, userId);
  if (user.role === "super_admin") await assertAnotherSuperAdmin(tx, userId);
  await tx.delete(users).where(eq(users.id, userId));
  await audit(tx, {
    userId: actorId,
    action: "user.delete",
    entityType: "user",
    entityId: userId,
    summary: `წაიშალა მომხმარებელი: ${user.email}`,
  });
}

// ── My account ──────────────────────────────────────────────────────────────

/** New own password: every other session of the user is signed out (`keepSessionId` = this one). */
export async function changeOwnPassword(tx: Tx, userId: number, password: string, keepSessionId: string | null) {
  await tx
    .update(users)
    .set({ passwordHash: await hashPassword(password), passwordScheme: "bcrypt", passwordChangedAt: new Date() })
    .where(eq(users.id, userId));
  await tx
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), keepSessionId ? ne(sessions.id, keepSessionId) : undefined));
  await audit(tx, { userId, action: "user.change_password", entityType: "user", entityId: userId, summary: "საკუთარი პაროლის შეცვლა" });
}

export async function updateOwnName(tx: Tx, userId: number, name: string) {
  const user = await lockUser(tx, userId);
  if (user.name === name) return;
  await tx.update(users).set({ name }).where(eq(users.id, userId));
  await audit(tx, {
    userId,
    action: "user.rename",
    entityType: "user",
    entityId: userId,
    summary: `სახელი: ${user.name || "—"} → ${name || "—"}`,
  });
}

/** Hides a store from (or shows it again on) the user's own overview page. Access is unchanged. */
export async function setStoreHidden(tx: Tx, userId: number, storeId: number, hidden: boolean) {
  const user = await lockUser(tx, userId);
  const has = user.hiddenStoreIds.includes(storeId);
  if (has === hidden) return;
  const next = hidden ? [...user.hiddenStoreIds, storeId] : user.hiddenStoreIds.filter((id) => id !== storeId);
  await tx.update(users).set({ hiddenStoreIds: next }).where(eq(users.id, userId));
  await audit(tx, {
    storeId,
    userId,
    action: hidden ? "user.hide_store" : "user.show_store",
    entityType: "user",
    entityId: userId,
    summary: hidden ? "მაღაზია დაიმალა მიმოხილვიდან" : "მაღაზია ისევ ჩანს მიმოხილვაში",
  });
}
