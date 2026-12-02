import { describe, expect, it } from "vitest";

import { buildIcs, googleCalendarUrl, icsHref, isIsoDate } from "./reminder";

const reminder = { date: "2026-12-31", title: "AlcoDraft: ბარი, ალფა", details: "ხაზი 1\nხაზი; 2" };

describe("reminder", () => {
  it("validates dates", () => {
    expect(isIsoDate("2026-12-31")).toBe(true);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("31-12-2026")).toBe(false);
  });

  it("builds an all-day Google Calendar link ending the next day", () => {
    const url = new URL(googleCalendarUrl(reminder));
    expect(url.origin + url.pathname).toBe("https://calendar.google.com/calendar/render");
    expect(url.searchParams.get("dates")).toBe("20261231/20270101");
    expect(url.searchParams.get("text")).toBe(reminder.title);
    expect(url.searchParams.get("details")).toBe(reminder.details);
  });

  it("links to the .ics endpoint with the same data", () => {
    const url = new URL(icsHref(reminder), "https://example.test");
    expect(url.pathname).toBe("/admin/reminder");
    expect(Object.fromEntries(url.searchParams)).toEqual(reminder);
  });

  it("builds a valid all-day .ics event with escaped text and folded lines", () => {
    const ics = buildIcs(reminder, "abc", new Date("2026-12-02T10:11:12.000Z"));
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20261231\r\n");
    expect(unfolded).toContain("DTEND;VALUE=DATE:20270101\r\n");
    expect(unfolded).toContain("DTSTAMP:20261202T101112Z\r\n");
    expect(unfolded).toContain("SUMMARY:AlcoDraft: ბარი\\, ალფა\r\n");
    expect(unfolded).toContain("DESCRIPTION:ხაზი 1\\nხაზი\; 2\r\n");
    expect(unfolded).toContain("UID:abc@alcodraft\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});
