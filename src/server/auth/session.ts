import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { eq, lt } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { cache } from "react";

import { db } from "@/server/db";
import { sessions, users } from "@/server/db/schema";

import { SESSION_COOKIE, SESSION_TOUCH_INTERVAL_MS, SESSION_TTL_MS, VIEW_AS_COOKIE } from "./constants";

export type UserRole = "super_admin" | "user" | "presale";

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  /** Set when a super admin is looking at the app as this (presale) user — see `getViewer`. */
  viewedBy?: { id: number; name: string };
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** The visitor's IP as reported by the platform (Vercel sets `x-forwarded-for`). */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64) || null;
}

/** Creates a session and sets the cookie. Call from Server Actions only. */
export async function createSession(userId: number): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const h = await headers();
  await db.insert(sessions).values({
    id: hashToken(token),
    userId,
    expiresAt,
    ipAddress: await clientIp(),
    userAgent: h.get("user-agent")?.slice(0, 400) ?? null,
  });
  await setSessionCookie(token, expiresAt);
}

/** Deletes the current session and its cookie. Call from Server Actions only. */
export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  store.delete(SESSION_COOKIE);
  store.delete(VIEW_AS_COOKIE);
}

/** Stored id of this request's session (to keep it when signing a user out elsewhere). */
export async function currentSessionId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

/**
 * The signed-in user for this request, or null. Deduplicated per request.
 * Reads cookies → must be rendered inside <Suspense>.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const id = hashToken(token);
  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      isActive: users.isActive,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, id))
    .limit(1);
  const now = Date.now();
  if (!row || !row.isActive || row.expiresAt.getTime() <= now) return null;

  // Sliding expiry, written at most once an hour.
  if (now - row.lastSeenAt.getTime() > SESSION_TOUCH_INTERVAL_MS) {
    await db
      .update(sessions)
      .set({ lastSeenAt: new Date(now), expiresAt: new Date(now + SESSION_TTL_MS) })
      .where(eq(sessions.id, id));
  }
  return { id: row.id, email: row.email, name: row.name, role: row.role };
});

/**
 * "View as presale user": a super admin sees the app exactly as that user does (menu, ობიექტები,
 * own cash book). The cookie only names the user; it works for nobody but a signed-in super admin.
 * Returns the presale user and the store the admin started from, or null.
 */
export const getViewAs = cache(async (): Promise<{ user: SessionUser; storeId: number } | null> => {
  const raw = (await cookies()).get(VIEW_AS_COOKIE)?.value;
  if (!raw) return null;
  const [userId, storeId] = raw.split(".").map(Number);
  if (!Number.isInteger(userId) || !Number.isInteger(storeId)) return null;
  const me = await getCurrentUser();
  if (me?.role !== "super_admin") return null;
  const [row] = await db
    .select({ id: users.id, email: users.email, name: users.name, role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!row || row.role !== "presale") return null;
  return { user: { ...row, viewedBy: { id: me.id, name: me.name || me.email } }, storeId };
});

/** Who the pages are rendered for: the presale user being viewed, otherwise the signed-in user. */
export const getViewer = cache(async (): Promise<SessionUser | null> => {
  return (await getViewAs())?.user ?? (await getCurrentUser());
});

/** Call from Server Actions only. A browser-session cookie: closing the browser ends the view. */
export async function setViewAs(userId: number, storeId: number): Promise<void> {
  (await cookies()).set(VIEW_AS_COOKIE, `${userId}.${storeId}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

export async function clearViewAs(): Promise<void> {
  (await cookies()).delete(VIEW_AS_COOKIE);
}

/** Housekeeping, run opportunistically on login. */
export async function deleteExpiredSessions(): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
