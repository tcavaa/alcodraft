import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";

import { buildIcs, isIsoDate } from "@/lib/reminder";

/**
 * A calendar event file (.ics) for „შეხსენება“ on an ობიექტი note. It only formats what the
 * link carries (date, title, text) — nothing is read from the database. /admin is behind the
 * session gate in `proxy.ts`.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const date = params.get("date") ?? "";
  if (!isIsoDate(date)) return new Response("Bad date", { status: 400 });
  const title = (params.get("title") ?? "").slice(0, 200) || "AlcoDraft";
  const details = (params.get("details") ?? "").slice(0, 2000);
  return new Response(buildIcs({ date, title, details }, randomUUID(), new Date()), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="alcodraft-${date}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
