/** Calendar reminders for an ობიექტი note: an all-day event the user adds to their own calendar. */

export interface Reminder {
  /** Tbilisi business date, `YYYY-MM-DD`. */
  date: string;
  title: string;
  details: string;
}

export const isIsoDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

const compact = (date: string) => date.replaceAll("-", "");

/** The day after — calendars treat the end of an all-day event as exclusive. */
function nextDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Opens Google Calendar's "new event" form, prefilled (works in the browser and the phone app). */
export function googleCalendarUrl(r: Reminder): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: r.title,
    dates: `${compact(r.date)}/${compact(nextDay(r.date))}`,
    details: r.details,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** Our own .ics endpoint — iPhone opens it straight in Apple Calendar's "add event" sheet. */
export function icsHref(r: Reminder): string {
  return `/admin/reminder?${new URLSearchParams({ date: r.date, title: r.title, details: r.details })}`;
}

const escapeText = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

const bytes = (value: string) => new TextEncoder().encode(value).length;

/** Lines longer than 75 bytes are folded (RFC 5545): continuation lines start with a space. */
function fold(line: string): string {
  const parts: string[] = [];
  let current = "";
  for (const char of line) {
    // A continuation line spends one byte on its leading space.
    if (bytes(current + char) > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
    }
    current += char;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

/** An all-day event with an alert at 09:00 that morning. */
export function buildIcs(r: Reminder, uid: string, stamp: Date): string {
  const dtstamp = stamp.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AlcoDraft//Reminder//KA",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}@alcodraft`,
    `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${compact(r.date)}`,
    `DTEND;VALUE=DATE:${compact(nextDay(r.date))}`,
    `SUMMARY:${escapeText(r.title)}`,
    `DESCRIPTION:${escapeText(r.details)}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeText(r.title)}`,
    "TRIGGER:PT9H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .map(fold)
    .join("\r\n")
    .concat("\r\n");
}
