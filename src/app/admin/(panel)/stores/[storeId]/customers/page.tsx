import { Palette, Plus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ArchivedTabs } from "@/components/data/archived-tabs";
import { ParamSelect } from "@/components/data/param-select";
import { SearchInput } from "@/components/data/search-input";
import { SortableHead } from "@/components/data/sortable-head";
import { HeadRow, TableCard } from "@/components/data/table-card";
import { EmptyState } from "@/components/empty-state";
import { Money } from "@/components/money";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CUSTOMER_COLOR_LABEL, CUSTOMER_COLORS } from "@/features/customers/colors";
import { COLOR_ROW, CustomerColorPicker } from "@/features/customers/components/customer-color";
import { CustomerComment } from "@/features/customers/components/customer-comment";
import { CustomerRowMenu } from "@/features/customers/components/customer-row-menu";
import { PhoneLinks } from "@/features/customers/components/phone-links";
import { customerPhones } from "@/features/customers/phones";
import { countCustomers, CUSTOMER_SORTS, listCustomers } from "@/features/customers/queries";
import { formatDate } from "@/lib/dates";
import { dec, formatQty } from "@/lib/money";
import { storeHref } from "@/lib/routes";
import { enumParam, param, sortParam } from "@/lib/search-params";
import { cn } from "@/lib/utils";
import { requireSalesStore } from "@/server/auth/dal";
import { customerScope } from "@/server/auth/scope";

export const metadata: Metadata = { title: "ობიექტები" };

export default async function CustomersPage({ params, searchParams }: PageProps<"/admin/stores/[storeId]/customers">) {
  const { storeId } = await params;
  const { store, user } = await requireSalesStore(storeId);
  const sp = await searchParams;
  const archived = param(sp, "archived") === "1";
  const sort = sortParam(sp, CUSTOMER_SORTS);
  const color = enumParam(sp, "color", CUSTOMER_COLORS);
  const q = param(sp, "q");
  const scope = customerScope(user);
  const presale = user.role === "presale";

  const [list, counts] = await Promise.all([
    listCustomers(store.id, { q, archived, sort, color }, scope),
    countCustomers(store.id, scope),
  ]);
  const pathname = storeHref(store.id, "customers");

  return (
    <>
      <PageHeader
        eyebrow={store.name}
        title="ობიექტები"
        description="მაღაზიები, რესტორნები და კომპანიები, რომლებსაც აწვდით პროდუქციას."
        actions={
          <Button asChild>
            <Link href={storeHref(store.id, "customers/new")}>
              <Plus />
              ახალი ობიექტი
            </Link>
          </Button>
        }
      />

      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput placeholder="სახელი, მისამართი, ტელეფონი, ს/ნ…" />
          <ArchivedTabs pathname={pathname} searchParams={sp} archived={archived} counts={counts} />
        </div>
        <ParamSelect
          param="color"
          value={color ?? "all"}
          label="ფერი"
          className="w-40"
          options={[
            { value: "all", label: "ყველა" },
            ...CUSTOMER_COLORS.map((c) => ({ value: c, label: CUSTOMER_COLOR_LABEL[c] })),
          ]}
        />
      </div>

      {list.rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={q ? "ვერაფერი მოიძებნა" : archived ? "სანაგვე ცარიელია" : "ობიექტები ჯერ არ არის"}
          description={q ? `"${q}" — სხვა სიტყვით სცადეთ.` : undefined}
        />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <HeadRow>
                <SortableHead column="color" first="asc" className="w-14 pr-0">
                  <Palette className="size-3.5" aria-label="ფერი" />
                </SortableHead>
                <SortableHead column="id" className="w-16">
                  ID
                </SortableHead>
                <SortableHead column="name">დასახელება</SortableHead>
                <SortableHead column="comment" className="hidden lg:table-cell">
                  კომენტარი
                </SortableHead>
                <SortableHead column="debt" className="text-right">
                  დარჩენილი (ვალი)
                </SortableHead>
                <SortableHead column="last" className="hidden text-right md:table-cell">
                  ბოლო ოპერაცია
                </SortableHead>
                <TableHead className="w-10" />
              </HeadRow>
            </TableHeader>
            <TableBody>
              {list.rows.map((c) => (
                <TableRow key={c.id} className={cn(c.color && COLOR_ROW[c.color])}>
                  <TableCell className="pr-0">
                    <CustomerColorPicker storeId={store.id} customerId={c.id} color={c.color} />
                  </TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{c.id}</TableCell>
                  <TableCell>
                    <div className="max-w-[22rem]">
                      <Link href={storeHref(store.id, `customers/${c.id}`)} className="block truncate font-medium hover:underline" title={c.name}>
                        {c.name}
                      </Link>
                      {c.addedBy && !presale ? (
                        <Badge variant="outline" className="my-0.5">
                          დაამატა: {c.addedBy}
                        </Badge>
                      ) : null}
                      {/* Wraps inside the name column (cells are nowrap) so it never runs into the comment. */}
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs whitespace-normal text-muted-foreground">
                        {c.address ? <span>{c.address}</span> : null}
                        <PhoneLinks {...customerPhones(c)} compact empty={c.address ? null : "—"} />
                      </div>
                      {/* The comment column shows from lg; below it the comment sits under the name. */}
                      {c.comment ? (
                        <div className="-mx-1.5 mt-0.5 min-w-52 whitespace-normal lg:hidden">
                          <CustomerComment storeId={store.id} customerId={c.id} name={c.name} comment={c.comment} />
                        </div>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="hidden w-[34%] lg:table-cell">
                    <CustomerComment storeId={store.id} customerId={c.id} name={c.name} comment={c.comment} />
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    <Money value={c.debt} tone="debt" />
                  </TableCell>
                  <TableCell className="hidden text-right text-muted-foreground md:table-cell">
                    {c.lastDate ? formatDate(c.lastDate) : "—"}
                  </TableCell>
                  <TableCell>
                    <CustomerRowMenu
                      storeId={store.id}
                      customerId={c.id}
                      name={c.name}
                      archived={archived}
                      canDelete={user.role === "super_admin"}
                      canArchive={!presale}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={2} />
                <TableCell colSpan={2} className="text-muted-foreground">
                  სულ {formatQty(list.total)} ობიექტი
                  {!dec(list.credit).isZero() ? (
                    <>
                      {" "}
                      · ზედმეტად გადახდილი <Money value={list.credit} currency />
                    </>
                  ) : null}
                </TableCell>
                <TableCell className="text-right text-base font-semibold">
                  <Money value={list.receivable} currency tone="debt" />
                </TableCell>
                <TableCell colSpan={2} className="hidden md:table-cell" />
              </TableRow>
            </TableFooter>
          </Table>
        </TableCard>
      )}
    </>
  );
}
