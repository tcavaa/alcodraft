"use client";

import { KeyRound, Shuffle, Trash2 } from "lucide-react";
import { useState } from "react";

import { ConfirmAction } from "@/components/confirm-action";
import { FormError, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { useActionForm } from "@/hooks/use-action-form";
import { useServerAction } from "@/hooks/use-server-action";
import type { ActionResult } from "@/lib/action-result";
import { PASSWORD_MIN } from "@/lib/policy";

import { deleteStoreAction, deleteUserAction, resetPasswordAction } from "../actions";
import type { CustomerAccessOption } from "../queries";

type Role = "super_admin" | "user" | "presale";

type FormAction = (prev: ActionResult | undefined, formData: FormData) => Promise<ActionResult>;

/** Random, readable temporary password (no ambiguous characters). */
function generatePassword(length = 12) {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

// ── Stores ──────────────────────────────────────────────────────────────────

export function StoreForm({
  action,
  defaults,
  submitLabel,
  showAdvanced,
}: {
  action: FormAction;
  defaults?: { name: string; sortOrder: number; isArchived: boolean };
  submitLabel: string;
  showAdvanced: boolean;
}) {
  const form = useActionForm(action);
  return (
    <form onSubmit={form.onSubmit} className="space-y-6">
      <FieldGroup>
        <TextField label="დასახელება" name="name" defaultValue={defaults?.name} error={form.errors?.name} required autoFocus />
        {showAdvanced ? (
          <>
            <TextField
              label="რიგითობა"
              name="sortOrder"
              type="number"
              min={0}
              defaultValue={defaults?.sortOrder ?? 0}
              error={form.errors?.sortOrder}
              description="მენიუში რიგითობა (პატარა რიცხვი — ზემოთ)."
            />
            <Field orientation="horizontal">
              <Switch id="isArchived" name="isArchived" defaultChecked={defaults?.isArchived} />
              <div>
                <FieldLabel htmlFor="isArchived">დაარქივებული</FieldLabel>
                <FieldDescription>დაარქივებულ მაღაზიას მხოლოდ სუპერ ადმინი ხედავს; მონაცემები ინახება.</FieldDescription>
              </div>
            </Field>
          </>
        ) : null}
      </FieldGroup>
      <FormError message={form.formError} />
      <div className="flex justify-end">
        <SubmitButton size="lg" pending={form.pending}>
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}

export function DeleteStoreButton({ storeId, name }: { storeId: number; name: string }) {
  return (
    <ConfirmAction
      trigger={
        <Button variant="destructive">
          <Trash2 />
          მაღაზიის წაშლა
        </Button>
      }
      title={`${name} — წაშლა?`}
      description="წაიშლება მხოლოდ ცარიელი მაღაზია (ობიექტების, პროდუქციის, ოპერაციების და ჩანაწერების გარეშე). სხვა შემთხვევაში დაარქივეთ."
      confirmLabel="წაშლა"
      destructive
      action={() => deleteStoreAction(storeId)}
    />
  );
}

// ── Users ───────────────────────────────────────────────────────────────────

export function UserForm({
  action,
  stores,
  customers,
  defaults,
  submitLabel,
  isCreate,
  isSelf,
}: {
  action: FormAction;
  stores: { id: number; name: string; isArchived: boolean }[];
  /** Every active ობიექტი (for the presale access picker). */
  customers: CustomerAccessOption[];
  defaults?: { id?: number; email: string; name: string; role: Role; isActive: boolean; storeIds: number[]; customerIds: number[] };
  submitLabel: string;
  isCreate: boolean;
  isSelf?: boolean;
}) {
  // Submitted without React's automatic form reset: after a save the checkboxes, switch and role
  // keep showing what was saved (a reset used to bring back the old access and save it again).
  const form = useActionForm(action);
  const errors = form.errors;
  const [role, setRole] = useState<Role>(defaults?.role ?? "user");
  const [password, setPassword] = useState("");
  const [storeIds, setStoreIds] = useState<number[]>(defaults?.storeIds ?? []);
  const [customerIds, setCustomerIds] = useState<Set<number>>(() => new Set(defaults?.customerIds));
  const toggleStore = (id: number, on: boolean) => setStoreIds((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)));
  const setCustomers = (ids: number[], on: boolean) =>
    setCustomerIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const chosenStores = stores.filter((s) => storeIds.includes(s.id));

  return (
    <form onSubmit={form.onSubmit} className="space-y-6">
      <FieldGroup className="grid gap-5 sm:grid-cols-2">
        <TextField label="ელფოსტა" name="email" type="email" defaultValue={defaults?.email} error={errors?.email} required autoComplete="off" />
        <TextField label="სახელი" name="name" defaultValue={defaults?.name} error={errors?.name} placeholder="მაგ.: ნიკა" />
        {isCreate ? (
          <Field data-invalid={Boolean(errors?.password)} className="sm:col-span-2">
            <FieldLabel htmlFor="password">პაროლი</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="password"
                name="password"
                type="text"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={PASSWORD_MIN}
              />
              <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())}>
                <Shuffle />
                გენერაცია
              </Button>
            </div>
            <FieldDescription>
              მინიმუმ {PASSWORD_MIN} სიმბოლო. გადაეცით მომხმარებელს — შეცვლა შეუძლია „ჩემი ანგარიშიდან“.
            </FieldDescription>
            {errors?.password ? <p className="text-sm text-destructive">{errors.password}</p> : null}
          </Field>
        ) : null}
      </FieldGroup>

      <FieldSet>
        <FieldLegend>როლი</FieldLegend>
        <RadioGroup name="role" value={role} onValueChange={(v) => setRole(v as Role)} className="grid gap-3 sm:grid-cols-3" disabled={isSelf}>
          <FieldLabel htmlFor="role-user">
            <Field orientation="horizontal">
              <RadioGroupItem value="user" id="role-user" />
              <div>
                <div className="font-medium">მომხმარებელი</div>
                <FieldDescription>ხედავს მხოლოდ მინიჭებულ მაღაზიებს.</FieldDescription>
              </div>
            </Field>
          </FieldLabel>
          <FieldLabel htmlFor="role-presale">
            <Field orientation="horizontal">
              <RadioGroupItem value="presale" id="role-presale" />
              <div>
                <div className="font-medium">პრისეილი</div>
                <FieldDescription>მხოლოდ მონიშნული ობიექტები და საკუთარი სალარო.</FieldDescription>
              </div>
            </Field>
          </FieldLabel>
          <FieldLabel htmlFor="role-super">
            <Field orientation="horizontal">
              <RadioGroupItem value="super_admin" id="role-super" />
              <div>
                <div className="font-medium">სუპერ ადმინი</div>
                <FieldDescription>ყველა მაღაზია, მომხმარებლები, წაშლა.</FieldDescription>
              </div>
            </Field>
          </FieldLabel>
        </RadioGroup>
        {isSelf ? <input type="hidden" name="role" value={role} /> : null}
      </FieldSet>

      {role !== "super_admin" ? (
        <FieldSet>
          <FieldLegend>მაღაზიები</FieldLegend>
          <FieldDescription>რომელ მაღაზიებზე ექნება წვდომა.</FieldDescription>
          <div className="grid gap-2 sm:grid-cols-2">
            {stores.map((s) => (
              <label key={s.id} className="flex items-center gap-3 rounded-lg border p-3 text-sm hover:bg-muted/50 has-[:checked]:border-gold/60 has-[:checked]:bg-accent/40">
                <Checkbox
                  name="storeIds"
                  value={String(s.id)}
                  checked={storeIds.includes(s.id)}
                  onCheckedChange={(on) => toggleStore(s.id, on === true)}
                />
                <span className="flex-1">{s.name}</span>
                {s.isArchived ? <span className="text-xs text-muted-foreground">არქივი</span> : null}
              </label>
            ))}
          </div>
        </FieldSet>
      ) : null}

      {role === "presale" ? (
        <FieldSet>
          <FieldLegend>ობიექტები</FieldLegend>
          <FieldDescription>
            პრისეილი ხედავს მხოლოდ მონიშნულ ობიექტებს (და მათ, რომლებსაც თვითონ დაამატებს). თითო მაღაზიაში ეხსნება საკუთარი სალარო.
          </FieldDescription>
          {chosenStores.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">ჯერ მონიშნეთ მაღაზია.</p>
          ) : (
            chosenStores.map((s) => (
              <CustomerAccessList
                key={s.id}
                storeName={s.name}
                customers={customers.filter((c) => c.storeId === s.id)}
                selected={customerIds}
                onToggle={setCustomers}
                userId={defaults?.id}
              />
            ))
          )}
          {/* Only ობიექტები of the chosen stores are sent. */}
          {customers
            .filter((c) => customerIds.has(c.id) && storeIds.includes(c.storeId))
            .map((c) => (
              <input key={c.id} type="hidden" name="customerIds" value={c.id} />
            ))}
        </FieldSet>
      ) : null}

      <Field orientation="horizontal">
        <Switch id="isActive" name="isActive" defaultChecked={defaults?.isActive ?? true} disabled={isSelf} />
        <div>
          <FieldLabel htmlFor="isActive">აქტიური</FieldLabel>
          <FieldDescription>გათიშული მომხმარებელი ვერ შედის სისტემაში (მიმდინარე სესიებიც უქმდება).</FieldDescription>
        </div>
        {isSelf ? <input type="hidden" name="isActive" value="on" /> : null}
      </Field>

      <FormError message={form.formError} />
      <div className="flex justify-end">
        <SubmitButton size="lg" pending={form.pending}>
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}

/** One store's ობიექტები with search and select-all (the hidden inputs are rendered by the form). */
function CustomerAccessList({
  storeName,
  customers,
  selected,
  onToggle,
  userId,
}: {
  storeName: string;
  customers: CustomerAccessOption[];
  selected: Set<number>;
  onToggle: (ids: number[], on: boolean) => void;
  userId?: number;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const visible = q ? customers.filter((c) => `${c.name} ${c.address}`.toLowerCase().includes(q)) : customers;
  const count = customers.filter((c) => selected.has(c.id)).length;
  const allVisible = visible.length > 0 && visible.every((c) => selected.has(c.id));
  return (
    <div className="rounded-lg border">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <div className="mr-auto text-sm font-medium">
          {storeName} <span className="font-normal text-muted-foreground">· მონიშნულია {count} / {customers.length}</span>
        </div>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ძებნა…"
          aria-label={`${storeName} — ობიექტის ძებნა`}
          className="h-8 w-44"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={visible.length === 0}
          onClick={() =>
            onToggle(
              visible.map((c) => c.id),
              !allVisible,
            )
          }
        >
          {allVisible ? "მოხსნა" : "ყველას მონიშვნა"}
        </Button>
      </div>
      {visible.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">{customers.length ? "ვერ მოიძებნა." : "ამ მაღაზიაში ობიექტები არ არის."}</p>
      ) : (
        <ul className="max-h-72 divide-y overflow-y-auto">
          {visible.map((c) => (
            <li key={c.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted/50">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={selected.has(c.id)}
                  onChange={(e) => onToggle([c.id], e.target.checked)}
                />
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{c.name}</span>
                  {c.address ? <span className="text-muted-foreground"> · {c.address}</span> : null}
                </span>
                {userId !== undefined && c.createdById === userId ? (
                  <span className="shrink-0 text-xs text-muted-foreground">თვითონ დაამატა</span>
                ) : null}
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ResetPasswordDialog({ userId, email }: { userId: number; email: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const { run, pending } = useServerAction();
  const submit = () => run(() => resetPasswordAction(userId, value), { onSuccess: () => setOpen(false) });
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (pending) return;
        setOpen(o);
        if (o) setValue(generatePassword());
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <KeyRound />
          პაროლის შეცვლა
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>ახალი პაროლი — {email}</DialogTitle>
          <DialogDescription>მომხმარებელი გამოვა ყველა მოწყობილობიდან. ახალი პაროლი გადაეცით პირადად.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" aria-label="ახალი პაროლი" />
          <Button type="button" variant="outline" size="icon" onClick={() => setValue(generatePassword())} aria-label="გენერაცია">
            <Shuffle />
          </Button>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            გაუქმება
          </Button>
          <Button onClick={submit} disabled={pending || value.length < PASSWORD_MIN}>
            {pending ? <Spinner /> : null}
            შენახვა
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteUserButton({ userId, email }: { userId: number; email: string }) {
  return (
    <ConfirmAction
      trigger={
        <Button variant="ghost" className="text-destructive hover:text-destructive">
          <Trash2 />
          წაშლა
        </Button>
      }
      title={`${email} — წაშლა?`}
      description="მომხმარებელი წაიშლება; მის მიერ შექმნილი ოპერაციები და ისტორია დარჩება. თუ მხოლოდ დროებით გსურთ — გათიშეთ."
      confirmLabel="წაშლა"
      destructive
      action={() => deleteUserAction(userId)}
    />
  );
}
