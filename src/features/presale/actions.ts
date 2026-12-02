"use server";

import { and, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";

import { storeHref } from "@/lib/routes";
import { HOME_PATH, LOGIN_PATH } from "@/server/auth/constants";
import { clearViewAs, getCurrentUser, getViewAs, setViewAs } from "@/server/auth/session";
import { db } from "@/server/db";
import { userStores, users } from "@/server/db/schema";

/**
 * Super admin: look at the app as a presale user of this store (their menu, „დაფა“, ობიექტები,
 * სალარო). Nothing can be changed while viewing — see `authorizeUser`.
 */
export async function viewAsPresalerAction(storeId: number, userId: number): Promise<void> {
  const me = await getCurrentUser();
  if (!me) redirect(LOGIN_PATH);
  if (me.role !== "super_admin") notFound();
  const [target] = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(userStores, and(eq(userStores.userId, users.id), eq(userStores.storeId, storeId)))
    .where(and(eq(users.id, userId), eq(users.role, "presale")))
    .limit(1);
  if (!target) notFound();
  await setViewAs(target.id, storeId);
  redirect(storeHref(storeId));
}

/** „მთავარზე დაბრუნება“: back to the super admin's own view, on the page they started from. */
export async function exitViewAsAction(): Promise<void> {
  const view = await getViewAs();
  await clearViewAs();
  redirect(view ? storeHref(view.storeId, "presale") : HOME_PATH);
}
