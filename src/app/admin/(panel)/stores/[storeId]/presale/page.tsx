import { ClipboardList, Handshake, ReceiptText, Users, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { FilterTabs } from "@/components/data/filter-tabs";
import { HeadRow, TableCard } from "@/components/data/table-card";
import { EmptyState } from "@/components/empty-state";
import { Money } from "@/components/money";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listCustomers } from "@/features/customers/queries";
import { listPresalerOpenOrders, listPresalerOperations, listPresalers, type Presaler } from "@/features/presale/queries";
import { hasNoPayment, OPERATION_KIND_LABEL, operationKind } from "@/features/sales/labels";
import { paymentLabel } from "@/features/sales/logic";
import { formatDate, formatDateTime, todayIso } from "@/lib/dates";
import { formatQty, sum } from "@/lib/money";
import { storeHref } from "@/lib/routes";
import { enumParam, intParam, type SearchParams } from "@/lib/search-params";
import { requireStore } from "@/server/auth/dal";
import { customerScope } from "@/server/auth/scope";

export const metadata: Metadata = { title: "პრისეილები" };

const PERIODS = [
  { value: "today", label: "დღეს" },
  { value: "7d", label: "7 დღე" },
  { value: "30d", label: "30 დღე" },
  { value: "all", label: "სულ" },
] as const;

/** First day of the period (today included); null = everything. */
function periodStart(today: string, period: (typeof PERIODS)[number]["value"]): string | null {
  if (period === "all") return null;
  if (period === "today") return today;
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - (period === "7d" ? 6 : 29))).toISOString().slice(0, 10);
}

/** Super admin: what every presale user of the store is working on. `?user=<id>` opens one of them. */
export default async function PresalePage({ params, searchParams }: PageProps<"/admin/stores/[storeId]/presale">) {
  const { storeId } = await params;
  const { store, user } = await requireStore(storeId);
  if (user.role !== "super_admin") notFound();
  const sp = await searchParams;
  const today = todayIso();
  const presalers = await listPresalers(store.id, today);
  const pathname = storeHref(store.id, "presale");
  const selectedId = intParam(sp, "user");
  const selected = selectedId ? presalers.find((p) => p.id === selectedId) : undefined;
  if (selectedId && !selected) notFound();

  if (selected) return <PresalerDetail storeId={store.id} storeName={store.name} presaler={selected} sp={sp} today={today} />;

  return (
    <>
      <PageHeader
        eyebrow={store.name}
        title="პრისეილები"
        description="ვინ რაზე მუშაობს: ობიექტები, დღევანდელი გაყიდვები და ხელზე არსებული თანხა."
        actions={
          <Button variant="outline" asChild>
            <Link href="/admin/settings/users/new">ახალი პრისეილი</Link>
          </Button>
        }
      />
      {presalers.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="ამ მაღაზიას პრისეილი არ ჰყავს"
          description="დაამატეთ მომხმარებელი როლით „პრისეილი“ და მონიშნეთ ეს მაღაზია."
        />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard
              accent
              icon={Wallet}
              label="პრისეილებთან არსებული თანხა"
              value={<Money value={sum(presalers.map((p) => p.balance))} currency />}
              hint="ჯერ არ გადმორიცხული მთავარ სალაროში"
            />
            <StatCard
              label="დღევანდელი გაყიდვა"
              value={<Money value={sum(presalers.map((p) => p.todayTotal))} currency />}
              hint={`${formatQty(presalers.reduce((a, p) => a + p.todayCount, 0))} მიწოდება · აღებული ${sum(presalers.map((p) => p.todayPaid)).toFixed(2)} ₾`}
            />
            <StatCard label="ამ თვის გაყიდვა" value={<Money value={sum(presalers.map((p) => p.monthTotal))} currency />} />
          </div>
          <TableCard>
            <Table>
              <TableHeader>
                <HeadRow>
                  <TableHead>პრისეილი</TableHead>
                  <TableHead className="text-right">ობიექტები</TableHead>
                  <TableHead className="text-right">დღეს გაყიდვა</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">დღეს აღებული</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">ამ თვეში</TableHead>
                  <TableHead className="hidden text-right md:table-cell">მისაღები</TableHead>
                  <TableHead className="text-right">სალარო</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">ბოლო ოპერაცია</TableHead>
                </HeadRow>
              </TableHeader>
              <TableBody>
                {presalers.map((p) => (
                  <TableRow key={p.id} className={p.isActive ? undefined : "opacity-55"}>
                    <TableCell>
                      <Link href={`${pathname}?user=${p.id}`} className="font-medium hover:underline">
                        {p.label}
                      </Link>
                      {!p.isActive ? (
                        <Badge variant="destructive" className="ml-2">
                          გათიშული
                        </Badge>
                      ) : null}
                      {p.openOrders ? (
                        <Badge variant="secondary" className="ml-2">
                          {p.openOrders} ღია შეკვეთა
                        </Badge>
                      ) : null}
                      <div className="text-xs text-muted-foreground">{p.email}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatQty(p.customers)}
                      {p.addedCustomers ? <div className="text-xs text-muted-foreground">+{p.addedCustomers} თვითონ</div> : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={p.todayTotal} tone="muted-zero" />
                      {p.todayCount ? <div className="text-xs text-muted-foreground">{p.todayCount} მიწოდება</div> : null}
                    </TableCell>
                    <TableCell className="hidden text-right sm:table-cell">
                      <Money value={p.todayPaid} tone="muted-zero" />
                    </TableCell>
                    <TableCell className="hidden text-right lg:table-cell">
                      <Money value={p.monthTotal} tone="muted-zero" />
                    </TableCell>
                    <TableCell className="hidden text-right md:table-cell">
                      <Money value={p.receivable} tone="debt" />
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      <Money value={p.balance} />
                    </TableCell>
                    <TableCell className="hidden text-right text-muted-foreground lg:table-cell">
                      {p.lastDate ? formatDate(p.lastDate) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        </>
      )}
    </>
  );
}

async function PresalerDetail({
  storeId,
  storeName,
  presaler: p,
  sp,
  today,
}: {
  storeId: number;
  storeName: string;
  presaler: Presaler;
  sp: SearchParams;
  today: string;
}) {
  const pathname = storeHref(storeId, "presale");
  const period = enumParam(sp, "period", PERIODS.map((x) => x.value)) ?? "today";
  const [operations, openOrders, own] = await Promise.all([
    listPresalerOperations(storeId, p.id, periodStart(today, period)),
    listPresalerOpenOrders(storeId, p.id),
    // Exactly the list the presale user sees.
    listCustomers(storeId, { archived: false, sort: null }, customerScope({ id: p.id, role: "presale" })),
  ]);

  return (
    <>
      <PageHeader
        back={{ href: pathname, label: "პრისეილები" }}
        eyebrow={storeName}
        title={p.label}
        description={
          <>
            {p.email} · {p.lastLoginAt ? `ბოლო შესვლა: ${formatDateTime(p.lastLoginAt)}` : "ჯერ არ შესულა"}
            {!p.isActive ? " · გათიშული" : ""}
          </>
        }
        actions={
          <>
            {p.accountId ? (
              <Button variant="outline" asChild>
                <Link href={`${storeHref(storeId, "finance")}?account=${p.accountId}`}>
                  <Wallet />
                  სალარო
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href={`/admin/settings/users/${p.id}`}>წვდომის შეცვლა</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard accent icon={Wallet} label="სალაროში (ხელზე)" value={<Money value={p.balance} currency />} hint="ჯერ არ გადმორიცხული" />
        <StatCard
          label="დღევანდელი გაყიდვა"
          value={<Money value={p.todayTotal} currency />}
          hint={
            <>
              {p.todayCount} მიწოდება · აღებული <Money value={p.todayPaid} currency />
            </>
          }
        />
        <StatCard label="ამ თვის გაყიდვა" value={<Money value={p.monthTotal} currency />} />
        <StatCard
          label="ობიექტების ვალი (მისაღები)"
          value={<Money value={p.receivable} currency tone="debt" />}
          hint={`${formatQty(p.customers)} ობიექტი`}
        />
      </div>

      <div className="mt-8 mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <ReceiptText className="size-4 text-muted-foreground" /> მისი ოპერაციები
        </h2>
        <FilterTabs
          pathname={pathname}
          searchParams={sp}
          param="period"
          value={period}
          options={PERIODS.map((x) => ({ value: x.value, label: x.label }))}
        />
      </div>
      {operations.rows.length === 0 ? (
        <EmptyState icon={ReceiptText} title="ამ პერიოდში ოპერაცია არ შეუქმნია" />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <HeadRow>
                <TableHead>თარიღი</TableHead>
                <TableHead>ობიექტი</TableHead>
                <TableHead className="text-right">აღებული თანხა</TableHead>
                <TableHead className="hidden text-right sm:table-cell">მეთოდი</TableHead>
                <TableHead className="text-right">სულ ჯამში</TableHead>
              </HeadRow>
            </TableHeader>
            <TableBody>
              {operations.rows.map((op) => {
                const k = operationKind(op);
                return (
                  <TableRow key={op.id}>
                    <TableCell className="whitespace-nowrap">
                      <Link href={storeHref(storeId, `operations/${op.id}`)} className="font-medium hover:underline">
                        {formatDate(op.date)}
                      </Link>
                      <div className="text-xs text-muted-foreground tabular-nums">#{op.number}</div>
                    </TableCell>
                    <TableCell>
                      <div className="flex max-w-[22rem] items-center gap-2">
                        <Link href={storeHref(storeId, `customers/${op.customerId}`)} className="truncate hover:underline" title={op.customerName}>
                          {op.customerName}
                        </Link>
                        {k !== "delivery" ? (
                          <Badge variant={k === "adjustment" ? "outline" : "secondary"} className="shrink-0">
                            {OPERATION_KIND_LABEL[k]}
                          </Badge>
                        ) : null}
                      </div>
                      {op.comment ? <div className="max-w-[22rem] truncate text-xs text-muted-foreground">{op.comment}</div> : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <Money value={op.paid} tone="muted-zero" />
                    </TableCell>
                    <TableCell className="hidden text-right text-muted-foreground sm:table-cell">
                      {hasNoPayment(k) ? "—" : paymentLabel(op.method)}
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      <Money value={op.total} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
            <TableFooter>
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={2}>
                  სულ ({formatQty(operations.count)} ოპერაცია)
                  {operations.count > operations.limit ? ` — ნაჩვენებია ბოლო ${operations.limit}` : ""}
                </TableCell>
                <TableCell className="text-right font-semibold">
                  <Money value={operations.paid} currency />
                </TableCell>
                <TableCell className="hidden sm:table-cell" />
                <TableCell className="text-right font-semibold">
                  <Money value={operations.total} currency />
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </TableCard>
      )}

      <h2 className="mt-8 mb-3 flex items-center gap-2 text-base font-semibold">
        <ClipboardList className="size-4 text-muted-foreground" /> მისი ღია შეკვეთები
        <span className="text-sm font-normal text-muted-foreground">{openOrders.length}</span>
      </h2>
      {openOrders.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card/50 p-6 text-center text-sm text-muted-foreground">ღია შეკვეთა არ აქვს.</p>
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <HeadRow>
                <TableHead>თარიღი</TableHead>
                <TableHead>ობიექტი</TableHead>
                <TableHead className="text-right">სულ ჯამში</TableHead>
              </HeadRow>
            </TableHeader>
            <TableBody>
              {openOrders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="whitespace-nowrap">
                    <Link href={storeHref(storeId, `orders/${o.id}`)} className="font-medium hover:underline">
                      {formatDate(o.date)}
                    </Link>
                    <div className="text-xs text-muted-foreground tabular-nums">#{o.number}</div>
                  </TableCell>
                  <TableCell>
                    <Link href={storeHref(storeId, `customers/${o.customerId}`)} className="hover:underline">
                      {o.customerName}
                    </Link>
                    {o.comment ? <div className="max-w-[22rem] truncate text-xs text-muted-foreground">{o.comment}</div> : null}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    <Money value={o.total} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}

      <h2 className="mt-8 mb-3 flex items-center gap-2 text-base font-semibold">
        <Users className="size-4 text-muted-foreground" /> მისი ობიექტები
        <span className="text-sm font-normal text-muted-foreground">{own.rows.length}</span>
      </h2>
      {own.rows.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card/50 p-6 text-center text-sm text-muted-foreground">
          ობიექტი არ აქვს მინიჭებული — მონიშნეთ „წვდომის შეცვლაში“.
        </p>
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <HeadRow>
                <TableHead>დასახელება</TableHead>
                <TableHead className="text-right">დარჩენილი (ვალი)</TableHead>
                <TableHead className="hidden text-right sm:table-cell">ბოლო ოპერაცია</TableHead>
              </HeadRow>
            </TableHeader>
            <TableBody>
              {own.rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={storeHref(storeId, `customers/${c.id}`)} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    {c.addedBy ? (
                      <Badge variant="outline" className="ml-2">
                        დაამატა: {c.addedBy}
                      </Badge>
                    ) : null}
                    {c.address ? <div className="text-xs text-muted-foreground">{c.address}</div> : null}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    <Money value={c.debt} tone="debt" />
                  </TableCell>
                  <TableCell className="hidden text-right text-muted-foreground sm:table-cell">
                    {c.lastDate ? formatDate(c.lastDate) : "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="hover:bg-transparent">
                <TableCell>სულ {formatQty(own.rows.length)} ობიექტი</TableCell>
                <TableCell className="text-right font-semibold">
                  <Money value={own.receivable} currency />
                </TableCell>
                <TableCell className="hidden sm:table-cell" />
              </TableRow>
            </TableFooter>
          </Table>
        </TableCard>
      )}
    </>
  );
}
