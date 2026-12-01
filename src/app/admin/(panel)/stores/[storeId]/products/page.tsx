import { Boxes, ClipboardList, PackageOpen, Plus } from "lucide-react";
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
import { NO_CATEGORY_LABEL, PRODUCT_CATEGORIES, PRODUCT_CATEGORY_LABEL } from "@/features/products/categories";
import { ProductRowMenu } from "@/features/products/components/product-row-menu";
import { countProducts, listProducts, listSupplierOptions } from "@/features/products/queries";
import { dec, formatQty } from "@/lib/money";
import { storeHref } from "@/lib/routes";
import { enumParam, intParam, param, sortParam } from "@/lib/search-params";
import { sortRows } from "@/lib/sort";
import { cn } from "@/lib/utils";
import { requireSalesStore } from "@/server/auth/dal";

export const metadata: Metadata = { title: "პროდუქცია" };

const SORTS = ["name", "stock", "price", "purchase", "changed"] as const;

export default async function ProductsPage({ params, searchParams }: PageProps<"/admin/stores/[storeId]/products">) {
  const { storeId } = await params;
  const { store, user } = await requireSalesStore(storeId);
  const sp = await searchParams;
  // Presale users only look prices and stock up: no purchase prices, no changes.
  const presale = user.role === "presale";
  const archived = param(sp, "archived") === "1";
  const supplierId = intParam(sp, "supplier");
  const status = enumParam(sp, "status", ["active", "inactive"] as const);
  const stock = enumParam(sp, "stock", ["out"] as const);
  const category = enumParam(sp, "category", [...PRODUCT_CATEGORIES, "none"] as const);
  const [list, counts, suppliers] = await Promise.all([
    listProducts(store.id, {
      q: param(sp, "q"),
      archived,
      supplierId,
      active: status ? status === "active" : undefined,
      outOfStock: stock === "out",
      category,
    }),
    countProducts(store.id),
    listSupplierOptions(store.id),
  ]);
  const rows = sortRows(list, sortParam(sp, SORTS), {
    name: (p) => p.name,
    stock: (p) => p.stockQty,
    price: (p) => dec(p.salePrice),
    purchase: (p) => dec(p.purchasePrice),
    changed: (p) => p.priceChanged,
  });
  const pathname = storeHref(store.id, "products");
  const totalStock = rows.reduce((a, r) => a + r.stockQty, 0);

  return (
    <>
      <PageHeader
        eyebrow={store.name}
        title="პროდუქცია"
        description={presale ? "ფასები და მარაგი საწყობში." : "ფასები, შემოტანის ფასები და მარაგი საწყობში."}
        actions={presale ? undefined : (
          <>
            <Button variant="outline" asChild>
              <Link href={storeHref(store.id, "products/inventory")}>
                <ClipboardList />
                ინვენტარიზაციის ისტორია
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={storeHref(store.id, "stock")}>
                <PackageOpen />
                საწყობი
              </Link>
            </Button>
            <Button asChild>
              <Link href={storeHref(store.id, "products/new")}>
                <Plus />
                ახალი პროდუქტი
              </Link>
            </Button>
          </>
        )}
      />
      {/* Wraps instead of squeezing the search box when the four filters don't fit on one line. */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <SearchInput placeholder="ჩაწერე დასახელება…" className="sm:w-64" />
          <ArchivedTabs pathname={pathname} searchParams={sp} archived={archived} counts={counts} />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {archived ? null : (
            <ParamSelect
              param="status"
              value={status ?? "all"}
              label="სტატუსი"
              className="w-40"
              options={[
                { value: "all", label: "ყველა" },
                { value: "active", label: "აქტიური" },
                { value: "inactive", label: "არააქტიური" },
              ]}
            />
          )}
          <ParamSelect
            param="category"
            value={category ?? "all"}
            label="კატეგორია"
            className="w-48"
            options={[
              { value: "all", label: "ყველა" },
              ...PRODUCT_CATEGORIES.map((c) => ({ value: c, label: PRODUCT_CATEGORY_LABEL[c] })),
              { value: "none", label: NO_CATEGORY_LABEL },
            ]}
          />
          <ParamSelect
            param="stock"
            value={stock ?? "all"}
            label="მარაგი"
            className="w-40"
            options={[
              { value: "all", label: "ყველა" },
              { value: "out", label: "ამოწურული" },
            ]}
          />
          {presale ? null : <ParamSelect
            param="supplier"
            value={supplierId ? String(supplierId) : "all"}
            label="მომწოდებელი"
            className="w-64"
            options={[{ value: "all", label: "ყველა" }, ...suppliers.map((s) => ({ value: String(s.id), label: s.name }))]}
          />}
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Boxes} title="პროდუქცია ვერ მოიძებნა" />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <HeadRow>
                <SortableHead column="name">დასახელება</SortableHead>
                <SortableHead column="stock" className="text-right">
                  რაოდენობა
                </SortableHead>
                <SortableHead column="price" className="text-right">
                  ფასი
                </SortableHead>
                {presale ? null : (
                  <SortableHead column="purchase" className="text-right">
                    შემოტანის ფასი
                  </SortableHead>
                )}
                <SortableHead column="changed" first="desc" className="hidden text-center md:table-cell">
                  ცვლილება
                </SortableHead>
                <TableHead className="w-10" />
              </HeadRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id} className={cn(!p.isActive && "text-muted-foreground")}>
                  <TableCell>
                    {presale ? (
                      <span className="font-medium">{p.name}</span>
                    ) : (
                      <Link href={storeHref(store.id, `products/${p.id}`)} className="font-medium hover:underline">
                        {p.name}
                      </Link>
                    )}
                    {!p.isActive ? (
                      <Badge variant="outline" className="ml-2 align-middle text-[0.7rem]">
                        არააქტიური
                      </Badge>
                    ) : null}
                    {p.category ? (
                      <Badge variant="secondary" className="ml-2 align-middle text-[0.7rem]">
                        {PRODUCT_CATEGORY_LABEL[p.category]}
                      </Badge>
                    ) : null}
                    {p.supplierName && !presale ? <div className="text-xs text-muted-foreground">{p.supplierName}</div> : null}
                  </TableCell>
                  <TableCell className={cn("text-right font-medium tabular-nums", p.stockQty <= 0 && "text-destructive")}>
                    {formatQty(p.stockQty)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Money value={p.salePrice} />
                  </TableCell>
                  {presale ? null : (
                    <TableCell className="text-right text-muted-foreground">
                      <Money value={p.purchasePrice} />
                    </TableCell>
                  )}
                  <TableCell className="hidden text-center md:table-cell">
                    {p.priceChanged ? <Badge variant="secondary">კი</Badge> : null}
                  </TableCell>
                  <TableCell>
                    {presale ? null : (
                      <ProductRowMenu
                        storeId={store.id}
                        productId={p.id}
                        name={p.name}
                        archived={archived}
                        active={p.isActive}
                        canDelete={user.role === "super_admin"}
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="hover:bg-transparent">
                <TableCell>{rows.length} პროდუქტი</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatQty(totalStock)}</TableCell>
                <TableCell colSpan={presale ? 3 : 4} />
              </TableRow>
            </TableFooter>
          </Table>
        </TableCard>
      )}
    </>
  );
}
