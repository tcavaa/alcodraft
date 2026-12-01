import { PageHeader } from "@/components/page-header";
import { formatDate, todayIso } from "@/lib/dates";
import { storeHref } from "@/lib/routes";
import { intParam, type SearchParams } from "@/lib/search-params";
import { requireSalesStore } from "@/server/auth/dal";
import { customerScope } from "@/server/auth/scope";

import { listCustomerOptionsWithDebt, listProductOptions } from "../queries";
import { OperationForm } from "./operation-form";

/** "ახალი ოპერაცია" / "ახალი შეკვეთა" — the same form; `?customer=<id>` preselects the customer. */
export async function NewDocumentPage({
  kind,
  storeId,
  searchParams,
}: {
  kind: "delivery" | "order";
  storeId: string;
  searchParams: SearchParams;
}) {
  const { store, user } = await requireSalesStore(storeId);
  const [products, customers] = await Promise.all([listProductOptions(store.id), listCustomerOptionsWithDebt(store.id, customerScope(user))]);
  const requested = intParam(searchParams, "customer");
  const initialCustomerId = customers.some((c) => c.id === requested) ? requested! : null;
  const list = kind === "delivery" ? "operations" : "orders";

  return (
    <>
      <PageHeader
        back={
          initialCustomerId
            ? { href: storeHref(store.id, `customers/${initialCustomerId}`), label: "ობიექტი" }
            : { href: storeHref(store.id, list), label: kind === "delivery" ? "ოპერაციები" : "შეკვეთები" }
        }
        eyebrow={`${store.name} · ${formatDate(todayIso())}`}
        title={kind === "delivery" ? "ახალი ოპერაცია" : "ახალი შეკვეთა"}
        description={
          kind === "delivery"
            ? "შეიყვანეთ შეტანილი და საჩუქარი; ბოლოს — აღებული თანხა. ნაშთი ითვლება ობიექტის გვერდიდან — „განაშთვა“."
            : "მარაგი და სალარო შეიცვლება მხოლოდ შეკვეთის დასრულებისას."
        }
      />
      <OperationForm
        key={initialCustomerId ?? "none"}
        storeId={store.id}
        kind={kind}
        products={products}
        customers={customers}
        initialCustomerId={initialCustomerId}
      />
    </>
  );
}
