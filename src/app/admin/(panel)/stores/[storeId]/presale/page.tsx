import { Eye, Handshake, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { HeadRow, TableCard } from "@/components/data/table-card";
import { EmptyState } from "@/components/empty-state";
import { Money } from "@/components/money";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { viewAsPresalerAction } from "@/features/presale/actions";
import { listPresalers } from "@/features/presale/queries";
import { formatDate, todayIso } from "@/lib/dates";
import { formatQty, sum } from "@/lib/money";
import { requireStore } from "@/server/auth/dal";

export const metadata: Metadata = { title: "პრისეილები" };

/**
 * Super admin: what every presale user of the store is working on. Clicking one switches the whole
 * app to that user's view (their menu, „დაფა“, ობიექტები, სალარო) until „მთავარზე დაბრუნება“.
 */
export default async function PresalePage({ params }: PageProps<"/admin/stores/[storeId]/presale">) {
  const { storeId } = await params;
  const { store, user } = await requireStore(storeId);
  if (user.role !== "super_admin") notFound();
  const today = todayIso();
  const presalers = await listPresalers(store.id, today);

  return (
    <>
      <PageHeader
        eyebrow={store.name}
        title="პრისეილები"
        description="ვინ რაზე მუშაობს. დააჭირეთ პრისეილს და სისტემას ისე ნახავთ, როგორც თვითონ ხედავს."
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
                      <form action={viewAsPresalerAction.bind(null, store.id, p.id)} className="inline">
                        <button type="submit" className="inline-flex cursor-pointer items-center gap-1.5 font-medium hover:underline" title="ნახვა მისი თვალით">
                          <Eye className="size-4 text-muted-foreground" />
                          {p.label}
                        </button>
                      </form>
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

