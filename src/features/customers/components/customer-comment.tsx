"use client";

import { BellRing, CalendarPlus, MessageSquareText, Pencil } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { Input } from "@/components/ui/input";
import { todayIso } from "@/lib/dates";
import { googleCalendarUrl, icsHref, isIsoDate } from "@/lib/reminder";
import { cn } from "@/lib/utils";

import { setCustomerCommentAction } from "../actions";

/** "07-10-2026 - " — the old app stamped the date in front of every note. */
function datePrefix() {
  const [y, m, d] = todayIso().split("-");
  return `${d}-${m}-${y} - `;
}

/**
 * Old "კომენტარის ჩანიშვნა": an inline note per customer.
 * `variant="inline"` for list rows, `"card"` for the customer page.
 */
export function CustomerComment({
  storeId,
  customerId,
  name,
  comment,
  variant = "inline",
}: {
  storeId: number;
  customerId: number;
  /** The ობიექტი's name — the title of a calendar reminder. */
  name: string;
  comment: string;
  variant?: "inline" | "card";
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(comment);
  // „შეხსენება“: pick a day, then add the note to the phone's own calendar.
  const [remind, setRemind] = useState(false);
  const [remindDate, setRemindDate] = useState("");
  const { run, pending } = useServerAction();
  const ref = useRef<HTMLTextAreaElement>(null);

  const save = () => run(() => setCustomerCommentAction(storeId, customerId, value), { onSuccess: () => setOpen(false) });

  const stamp = () => {
    const next = datePrefix() + value;
    setValue(next);
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(datePrefix().length, datePrefix().length);
    });
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setValue(comment);
          setRemind(false);
          setRemindDate("");
        }
      }}
    >
      <PopoverTrigger asChild>
        {variant === "inline" ? (
          <button
            type="button"
            className={cn(
              "group flex w-full max-w-md items-start gap-1.5 rounded-md px-1.5 py-1 text-left text-sm hover:bg-muted",
              !comment && "text-muted-foreground/60",
            )}
          >
            <span className="line-clamp-2 flex-1 whitespace-pre-line">{comment || "კომენტარის დამატება"}</span>
            <Pencil className="mt-0.5 size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
          </button>
        ) : (
          <Button variant="outline" size="sm">
            <MessageSquareText />
            კომენტარის შეცვლა
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-[min(28rem,90vw)]" align="start">
        <div className="space-y-3">
          <Textarea
            ref={ref}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            rows={6}
            placeholder="კომენტარი…"
            aria-label="კომენტარი"
            className="resize-y"
            autoFocus
          />
          {remind ? (
            <ReminderPicker
              date={remindDate}
              onDate={setRemindDate}
              reminder={{ date: remindDate, title: `AlcoDraft: ${name}`, details: value.trim() }}
            />
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              <Button type="button" variant="ghost" size="sm" onClick={stamp}>
                <CalendarPlus />
                თარიღის ჩასმა
              </Button>
              <Button type="button" variant={remind ? "secondary" : "ghost"} size="sm" aria-expanded={remind} onClick={() => setRemind((v) => !v)}>
                <BellRing />
                შეხსენება
              </Button>
            </div>
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)} disabled={pending}>
                გაუქმება
              </Button>
              <Button type="button" size="sm" onClick={save} disabled={pending}>
                {pending ? <Spinner /> : null}
                შენახვა
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** The day picker (the phone's own calendar) and the two "add to calendar" links. */
function ReminderPicker({
  date,
  onDate,
  reminder,
}: {
  date: string;
  onDate: (date: string) => void;
  reminder: { date: string; title: string; details: string };
}) {
  const ready = isIsoDate(date);
  return (
    <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
      <label className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
        <span className="text-muted-foreground">რომელ დღეს შეგახსენოთ?</span>
        <Input
          type="date"
          value={date}
          min={todayIso()}
          onChange={(e) => onDate(e.target.value)}
          className="h-9 w-auto bg-background"
          autoFocus
        />
      </label>
      {ready ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            {/* A file, not a page: the phone opens it in its calendar. */}
            <a href={icsHref(reminder)}>Apple Calendar</a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={googleCalendarUrl(reminder)} target="_blank" rel="noopener noreferrer">
              Google Calendar
            </a>
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">აირჩიეთ დღე და დაამატეთ თქვენს კალენდარში.</p>
      )}
    </div>
  );
}
